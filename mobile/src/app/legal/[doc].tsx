// Términos y Condiciones / Política de Privacidad (obligatorios para publicar en tiendas).
// Los textos viven en lib/legal.ts.
import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { LEGAL_DOCS, type LegalDocId } from '@/lib/legal';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const content = LEGAL_DOCS[doc as LegalDocId] ?? LEGAL_DOCS.terms;
  return (
    <>
      <Stack.Screen options={{ title: content.title }} />
      <ScrollView className="flex-1 bg-surface" contentContainerClassName="gap-6 p-5 pb-10">
        {content.sections.map((section) => (
          <View key={section.title} className="gap-3">
            <Text className="text-lg font-bold text-fg" accessibilityRole="header">
              {section.title}
            </Text>
            {section.paragraphs.map((p) => (
              <View key={p.n} className="gap-1.5">
                <Text className="text-base leading-6 text-fg">
                  <Text className="font-semibold text-fg-muted">{p.n} </Text>
                  {p.text}
                </Text>
                {p.bullets?.map((b) => (
                  <View key={b} className="flex-row gap-2 pl-3">
                    <Text className="text-base leading-6 text-fg-muted">•</Text>
                    <Text className="flex-1 text-base leading-6 text-fg">{b}</Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </>
  );
}
