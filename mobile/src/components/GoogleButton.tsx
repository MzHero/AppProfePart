// Botón "Continuar con Google" (login y registro) y el separador "o" que lo acompaña.
// El logo usa los colores oficiales de Google: es la única excepción a los tokens del tema
// (las pautas de marca de Google no permiten cambiarlos).
import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Button } from './ui';

function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#FFC107"
        d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"
      />
      <Path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <Path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <Path
        fill="#1976D2"
        d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"
      />
    </Svg>
  );
}

export function GoogleButton({
  label = 'Continuar con Google',
  onPress,
  loading,
}: {
  label?: string;
  onPress: () => void;
  loading?: boolean;
}) {
  return (
    <Button
      label={label}
      variant="outline"
      icon={<GoogleLogo />}
      onPress={onPress}
      loading={loading}
    />
  );
}

/** Línea con una "o" en el medio, entre el formulario y el botón de Google. */
export function OrDivider() {
  return (
    <View className="flex-row items-center gap-3 py-1">
      <View className="h-px flex-1 bg-line" />
      <Text className="text-sm text-fg-soft">o</Text>
      <View className="h-px flex-1 bg-line" />
    </View>
  );
}
