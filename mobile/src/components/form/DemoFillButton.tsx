import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formStyles } from './formStyles';

/**
 * Client demo, demo builds only: "Fill this page" on the form screens. Require this module ONLY behind
 * the inline build-time flag (`process.env.EXPO_PUBLIC_DEMO_MODE === "true" ? require(...) : null`) so
 * Metro drops it from non-demo bundles. Not exported from the form components index for that reason.
 */
export default function DemoFillButton({ onPress, style }: { onPress: () => void; style?: object }) {
  return (
    <View style={[styles.wrap, style]}>
      <TouchableOpacity style={[formStyles.secondaryButton, styles.button]} onPress={onPress} accessibilityRole="button" accessibilityLabel="Fill this page with demo answers">
        <Text style={styles.tag}>Demo</Text>
        <Text style={formStyles.secondaryButtonText}>Fill this page</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', marginBottom: 12 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, borderStyle: 'dashed' },
  tag: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    textTransform: 'uppercase',
    overflow: 'hidden',
  },
});
