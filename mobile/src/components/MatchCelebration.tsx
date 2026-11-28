// Animación de "¡Es un match!": las dos fotos entran desde los costados y en el medio caen
// libros que se van apilando. Mientras caen se abren, aletean y se les pasan las hojas; al llegar a
// la pila se cierran y la pila se hunde un poco con cada golpe.
// Se muestra al profesor cuando acepta y al alumno cuando lo aceptan.
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { Modal, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useAppTheme } from '@/providers/AppThemeProvider';
import { Button, InitialAvatar } from './ui';

export interface CelebrationPerson {
  name: string;
  avatarUrl?: string;
}

const AVATAR = 100;
/** Cuánto se separa cada foto del centro, para dejar lugar a la pila de libros. */
const AVATAR_SPREAD = 44;

// ---------------------------------------------------------------------------------------------
// Libros
// ---------------------------------------------------------------------------------------------

type BookColor = 'brand' | 'accent' | 'success' | 'star';

/**
 * Pila de abajo hacia arriba. `tilt`: inclinación final · `turn`: hacia dónde se da vuelta (arranca boca abajo) ·
 * `drift`: cuánto lo empuja el aire hacia un costado · `flip`: lomo a la derecha ·
 * `ribbon`: señalador que asoma de las hojas.
 */
interface BookSpec {
  width: number;
  height: number;
  color: BookColor;
  ribbon?: BookColor;
  dx: number;
  tilt: number;
  turn: 1 | -1;
  drift: number;
  flip?: boolean;
}

const BOOKS: BookSpec[] = [
  {
    width: 104,
    height: 28,
    color: 'brand',
    ribbon: 'star',
    dx: 0,
    tilt: -1.5,
    turn: -1,
    drift: 14,
  },
  { width: 90, height: 23, color: 'accent', dx: 6, tilt: 2.5, turn: 1, drift: -16, flip: true },
  {
    width: 98,
    height: 26,
    color: 'success',
    ribbon: 'accent',
    dx: -4,
    tilt: -2,
    turn: -1,
    drift: 12,
  },
  { width: 82, height: 22, color: 'star', dx: 3, tilt: 4, turn: 1, drift: -12, flip: true },
];

const STACK_WIDTH = 110;
const STACK_HEIGHT = BOOKS.reduce((sum, b) => sum + b.height, 0);
/** Altura de la pila debajo de cada libro (dónde se apoya). */
const BOOK_BOTTOMS = BOOKS.map((_, i) => BOOKS.slice(0, i).reduce((sum, b) => sum + b.height, 0));

const FALL_DISTANCE = 270;
const FALL_MS = 600;
const SQUASH_MS = 180;
const FIRST_DELAY_MS = 300;
const GAP_MS = 230;
const BOOK_DELAYS = BOOKS.map((_, i) => FIRST_DELAY_MS + i * GAP_MS);
/** Cuándo toca la pila cada libro. */
const LAND_TIMES = BOOK_DELAYS.map((d) => d + FALL_MS);
/** Duración total: el último libro termina de asentarse en este momento. */
const BOOKS_TOTAL_MS = LAND_TIMES[LAND_TIMES.length - 1] + SQUASH_MS;

/** Apertura máxima del libro en el aire (ángulo entre las dos tapas, en grados). */
const MAX_OPEN_DEG = 70;
const COVER = 4;
const SPINE = 9;
/** El lomo hace de bisagra: tapas y hojas giran alrededor de este punto. */
const HINGE_X = SPINE / 2;
const LEAVES = 3;

/** Color de las hojas: igual en tema claro y oscuro. */
const PAGES = '#FBF4E2';
const PAGE_EDGE = '#EADFC4';
const PAGE_LINE = 'rgba(120, 96, 50, 0.25)';

function clamp01(x: number) {
  'worklet';
  return Math.min(Math.max(x, 0), 1);
}

function smooth(x: number) {
  'worklet';
  return x * x * (3 - 2 * x);
}

/** 0 → 1 pasándose un poco y volviendo, como algo que se acomoda. */
function easeOutBack(x: number) {
  'worklet';
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

/** Ángulo entre las tapas a los `t` ms de empezar a caer: se abre, aletea y se cierra antes de llegar. */
function openAngle(t: number) {
  'worklet';
  const f = t / FALL_MS;
  if (f <= 0 || f >= 1) return 0;
  const opening = smooth(clamp01(f / 0.25));
  const closing = 1 - smooth(clamp01((f - 0.75) / 0.22));
  const flap = 0.82 + 0.18 * Math.sin(t * 0.04);
  return MAX_OPEN_DEG * opening * closing * flap;
}

export function MatchCelebration({
  visible,
  me,
  other,
  subtitle,
  onChat,
  onClose,
}: {
  visible: boolean;
  me: CelebrationPerson;
  other: CelebrationPerson;
  subtitle: string;
  onChat: () => void;
  onClose: () => void;
}) {
  const { colors } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const avatars = useSharedValue(0);
  /** Tiempo de la caída de libros, en ms (0 → BOOKS_TOTAL_MS). */
  const books = useSharedValue(0);
  const text = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    if (reduceMotion) {
      avatars.set(1);
      books.set(BOOKS_TOTAL_MS);
      text.set(1);
      return;
    }
    avatars.set(0);
    books.set(0);
    text.set(0);
    avatars.set(withSpring(1, { damping: 13, stiffness: 120 }));
    books.set(withTiming(BOOKS_TOTAL_MS, { duration: BOOKS_TOTAL_MS, easing: Easing.linear }));
    text.set(withDelay(500, withTiming(1, { duration: 450 })));
  }, [visible, reduceMotion, avatars, books, text]);

  const leftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - avatars.get()) * -220 - AVATAR_SPREAD },
      { rotateZ: `${-8 * avatars.get()}deg` },
    ],
  }));
  const rightStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (1 - avatars.get()) * 220 + AVATAR_SPREAD },
      { rotateZ: `${8 * avatars.get()}deg` },
    ],
  }));
  const textStyle = useAnimatedStyle(() => ({
    opacity: text.get(),
    transform: [{ translateY: (1 - text.get()) * 16 }],
  }));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center bg-black/70 px-6">
        <View className="w-full max-w-[380px] items-center gap-8">
          <Animated.View style={textStyle}>
            <View className="items-center gap-2">
              <Text className="text-center text-4xl font-extrabold text-white">¡Es un match!</Text>
              <Text className="text-center text-base text-white/80">{subtitle}</Text>
            </View>
          </Animated.View>

          <View className="h-36 w-full flex-row items-center justify-center">
            <Animated.View style={leftStyle}>
              <Avatar person={me} border={colors.brand} />
            </Animated.View>
            <Animated.View style={rightStyle}>
              <Avatar person={other} border={colors.accent} />
            </Animated.View>

            {/* Pila de libros que caen en el medio */}
            <View className="absolute items-center justify-center" pointerEvents="none">
              <View style={{ width: STACK_WIDTH, height: STACK_HEIGHT }}>
                {BOOKS.map((book, i) => (
                  <FallingBook
                    key={i}
                    index={i}
                    time={books}
                    color={colors[book.color]}
                    ribbon={book.ribbon ? colors[book.ribbon] : undefined}
                  />
                ))}
              </View>
            </View>
          </View>

          <Animated.View style={[{ width: '100%' }, textStyle]}>
            <View className="gap-3">
              <Button label="Enviar mensaje" variant="primary" onPress={onChat} />
              <Button label="Seguir explorando" variant="outline" onPress={onClose} />
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

function Avatar({ person, border }: { person: CelebrationPerson; border: string }) {
  return (
    <View
      style={{ borderWidth: 4, borderColor: border, borderRadius: AVATAR / 2 + 4 }}
      className="overflow-hidden bg-surface">
      {person.avatarUrl ? (
        <Image
          source={{ uri: person.avatarUrl }}
          style={{ width: AVATAR, height: AVATAR }}
          contentFit="cover"
        />
      ) : (
        <InitialAvatar name={person.name} size={AVATAR} />
      )}
    </View>
  );
}

/**
 * Un libro de la pila, visto de perfil (tapa dura): tapas de color arriba y abajo, lomo redondeado
 * y el canto de las hojas a la vista. Las dos mitades giran alrededor del lomo para abrirse.
 */
function FallingBook({
  index,
  time,
  color,
  ribbon,
}: {
  index: number;
  time: SharedValue<number>;
  color: string;
  ribbon?: string;
}) {
  const { width, height, dx, tilt, turn, drift, flip } = BOOKS[index];
  const delay = BOOK_DELAYS[index];
  const half = height / 2;

  // Caída con gravedad (ease-in), empujada de costado por el aire y girando. Al tocar la pila se
  // aplasta, y cada libro que cae encima lo vuelve a hundir un poco.
  const fallStyle = useAnimatedStyle(() => {
    const t = time.get() - delay;
    const f = clamp01(t / FALL_MS);
    const eased = f * f;
    let squash = 0;
    for (let k = index; k < LAND_TIMES.length; k++) {
      const a = (time.get() - LAND_TIMES[k]) / SQUASH_MS;
      if (a > 0 && a < 1) squash += Math.sin(a * Math.PI) * (k === index ? 1 : 0.35);
    }
    // Arranca boca abajo y en el aire se da vuelta: termina de girar un poco antes de llegar, se
    // pasa apenas y vuelve (easeOutBack) para acomodarse y caer derecho.
    const turnProgress = easeOutBack(clamp01((f - 0.08) / 0.72));
    const rotation = tilt + turn * 180 * (1 - turnProgress);
    return {
      position: 'absolute',
      left: (STACK_WIDTH - width) / 2 + dx,
      bottom: BOOK_BOTTOMS[index],
      width,
      height,
      opacity: t > 0 ? 1 : 0,
      transform: [
        { translateX: Math.sin(f * Math.PI) * drift },
        { translateY: (1 - eased) * -FALL_DISTANCE + squash * 2 },
        { rotateZ: `${rotation}deg` },
        { scaleX: 1 + squash * 0.05 },
        { scaleY: 1 - squash * 0.12 },
      ],
    };
  });

  const upperStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${-openAngle(time.get() - delay) / 2}deg` }],
  }));
  const lowerStyle = useAnimatedStyle(() => ({
    transform: [{ rotateZ: `${openAngle(time.get() - delay) / 2}deg` }],
  }));

  const pagesInset = { left: SPINE - 2, right: 2 };

  return (
    <Animated.View style={fallStyle}>
      {/* Espejado para los libros con el lomo a la derecha */}
      <View style={{ flex: 1, transform: [{ scaleX: flip ? -1 : 1 }] }}>
        {/* Mitad de abajo: tapa + hojas */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: 0,
              top: half,
              width,
              height: half,
              transformOrigin: [HINGE_X, 0, 0],
            },
            lowerStyle,
          ]}>
          <Pages style={{ ...pagesInset, top: 0, bottom: COVER }} />
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: COVER,
              backgroundColor: color,
              borderTopRightRadius: 1,
              borderBottomRightRadius: 2,
            }}
          />
          {ribbon && (
            <View
              style={{
                position: 'absolute',
                right: 14,
                bottom: -6,
                width: 4,
                height: 9,
                backgroundColor: ribbon,
                borderBottomLeftRadius: 1,
                borderBottomRightRadius: 1,
              }}
            />
          )}
        </Animated.View>

        {/* Hojas sueltas que pasan de una tapa a la otra mientras el libro está abierto */}
        {Array.from({ length: LEAVES }, (_, i) => (
          <Leaf key={i} index={i} time={time} delay={delay} width={width} half={half} />
        ))}

        {/* Mitad de arriba: tapa + hojas */}
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: 0,
              top: 0,
              width,
              height: half,
              transformOrigin: [HINGE_X, half, 0],
            },
            upperStyle,
          ]}>
          <Pages style={{ ...pagesInset, top: COVER, bottom: 0 }} />
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              height: COVER,
              backgroundColor: color,
              borderTopRightRadius: 2,
              borderBottomRightRadius: 1,
            }}
          />
        </Animated.View>

        {/* Lomo redondeado con dos nervios */}
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: SPINE,
            height,
            backgroundColor: color,
            borderTopLeftRadius: half,
            borderBottomLeftRadius: half,
            justifyContent: 'space-evenly',
            alignItems: 'flex-end',
            paddingVertical: 3,
          }}>
          <View style={{ width: 4, height: 1.5, backgroundColor: 'rgba(255,255,255,0.55)' }} />
          <View style={{ width: 4, height: 1.5, backgroundColor: 'rgba(255,255,255,0.55)' }} />
        </View>
      </View>
    </Animated.View>
  );
}

/** Bloque de hojas visto de canto, con rayitas. */
function Pages({ style }: { style: { left: number; right: number; top: number; bottom: number } }) {
  return (
    <View
      style={{
        position: 'absolute',
        ...style,
        backgroundColor: PAGES,
        borderRightWidth: 1,
        borderColor: PAGE_EDGE,
        justifyContent: 'space-evenly',
      }}>
      <View style={{ height: 1, backgroundColor: PAGE_LINE }} />
      <View style={{ height: 1, backgroundColor: PAGE_LINE }} />
    </View>
  );
}

/** Una hoja suelta: va y viene entre las dos tapas mientras el libro está abierto. */
function Leaf({
  index,
  time,
  delay,
  width,
  half,
}: {
  index: number;
  time: SharedValue<number>;
  delay: number;
  width: number;
  half: number;
}) {
  const style = useAnimatedStyle(() => {
    const t = time.get() - delay;
    const open = openAngle(t);
    const phase = (t * 0.0028 + index / LEAVES) % 1;
    const swing = smooth(1 - Math.abs(2 * phase - 1));
    return {
      opacity: open > 4 ? 1 : 0,
      transform: [{ rotateZ: `${-open / 2 + open * swing}deg` }],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: HINGE_X,
          top: half - 1,
          width: width - HINGE_X - 4,
          height: 2,
          borderRadius: 1,
          backgroundColor: PAGES,
          transformOrigin: [0, 1, 0],
        },
        style,
      ]}
    />
  );
}
