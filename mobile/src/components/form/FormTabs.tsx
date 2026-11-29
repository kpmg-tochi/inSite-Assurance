import React, { useEffect, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View, type ScrollViewInstance } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { FormIssue } from '../../utils/visitForm';
import type { FormScopeBanner } from '../../utils/formScope';
import type { FormTab, TabMark, TabSubmitGate } from '../../utils/formTabs';
import { FORM_COLORS, formStyles } from './formStyles';

/**
 * Monitoring report form tabs (2026-11-27): the tab bar (one chip per form block, scrolls sideways,
 * the selected chip kept in view), the scope banner, the "to fix in this section" card and the footer
 * whose review button stays disabled until every tab is complete. Shared by the visit form and the
 * needs verification form; states come from `utils/formTabs.ts` and `utils/formScope.ts`.
 */

const MARK_ICON: Record<TabMark, { name: React.ComponentProps<typeof Feather>['name']; color: string }> = {
  DONE: { name: 'check-circle', color: FORM_COLORS.ok },
  INCOMPLETE: { name: 'alert-triangle', color: FORM_COLORS.error },
  NOT_OPENED: { name: 'alert-circle', color: FORM_COLORS.muted },
};

/** The mark of a tab: an icon whose meaning is also in the tab's accessibility label. */
export function TabMarkIcon({ mark, size = 16 }: { mark: TabMark; size?: number }) {
  const icon = MARK_ICON[mark];
  return <Feather name={icon.name} size={size} color={icon.color} accessibilityElementsHidden importantForAccessibility="no" />;
}

export function FormTabBar({ tabs, selectedIndex, onSelect }: { tabs: FormTab[]; selectedIndex: number; onSelect: (index: number) => void }) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const layouts = useRef(new Map<number, { x: number; width: number }>());
  const viewWidth = useRef(0);

  const scrollToSelected = (animated: boolean) => {
    const l = layouts.current.get(selectedIndex);
    if (!l || !viewWidth.current) return;
    scrollRef.current?.scrollTo({ x: Math.max(0, l.x - (viewWidth.current - l.width) / 2), animated });
  };

  useEffect(() => {
    scrollToSelected(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIndex]);

  return (
    <View style={styles.bar}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.barContent}
        onLayout={(e) => {
          viewWidth.current = e.nativeEvent.layout.width;
          scrollToSelected(false);
        }}
        accessibilityRole="tablist"
      >
        {tabs.map((t) => {
          const selected = t.index === selectedIndex;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.chip, selected && styles.chipOn]}
              onPress={() => onSelect(t.index)}
              onLayout={(e) => {
                layouts.current.set(t.index, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width });
                if (selected) scrollToSelected(false);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t.a11yLabel}
              testID={`form-tab-${t.key}`}
            >
              <TabMarkIcon mark={t.mark} />
              <Text style={[styles.chipText, selected && styles.chipTextOn]} numberOfLines={1}>
                {t.index + 1}. {t.chipTitle}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** "What this report covers": the scope of the form (work phase, whole project, picked, sites). */
export function FormScopeBannerView({ banner }: { banner: FormScopeBanner }) {
  return (
    <View style={styles.banner} accessible accessibilityLabel={[banner.title, banner.text, ...banner.details].join('. ')}>
      <View style={styles.bannerHead}>
        <Feather name="info" size={14} color={FORM_COLORS.brand} />
        <Text style={styles.bannerTitle}>{banner.title}</Text>
      </View>
      <Text style={styles.bannerText}>{banner.text}</Text>
      {banner.details.map((d) => (
        <Text key={d} style={styles.bannerDetail}>
          {d}
        </Text>
      ))}
    </View>
  );
}

/** The open tab's issues in one place (each question also shows its own "To fix" line). */
export function TabIssuesCard({ issues }: { issues: FormIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <View style={styles.issues} accessibilityLiveRegion="polite">
      <View style={styles.bannerHead}>
        <TabMarkIcon mark="INCOMPLETE" size={14} />
        <Text style={[formStyles.label, { color: FORM_COLORS.error }]}>
          To fix in this section ({issues.length})
        </Text>
      </View>
      {issues.map((i, n) => (
        <Text key={`${i.path}-${i.code}-${i.unitId ?? ''}-${n}`} style={formStyles.error}>
          • {i.label === i.path ? i.message : `${i.label}: ${i.message}`}
        </Text>
      ))}
    </View>
  );
}

/**
 * The review button, disabled until every tab is complete, with the reason ("2 sections incomplete")
 * as a link to the first incomplete tab.
 */
export function FormTabFooter({
  gate,
  readOnly,
  onReview,
  onShowIncomplete,
  reviewLabel = 'Review and submit',
}: {
  gate: TabSubmitGate;
  readOnly: boolean;
  onReview: () => void;
  onShowIncomplete: () => void;
  reviewLabel?: string;
}) {
  if (readOnly) return null;
  return (
    <View style={{ marginTop: 16 }}>
      <TouchableOpacity
        style={[formStyles.primaryButton, !gate.ready && formStyles.disabled]}
        disabled={!gate.ready}
        onPress={onReview}
        accessibilityRole="button"
        accessibilityState={{ disabled: !gate.ready }}
        accessibilityLabel={gate.ready ? reviewLabel : `${reviewLabel}, not available: ${gate.reason}`}
      >
        <Text style={formStyles.primaryButtonText}>{reviewLabel}</Text>
      </TouchableOpacity>
      {gate.reason ? (
        <TouchableOpacity
          onPress={onShowIncomplete}
          style={styles.reason}
          accessibilityRole="link"
          accessibilityLabel={`${gate.reason}. Go to the first incomplete section`}
        >
          <TabMarkIcon mark="INCOMPLETE" size={14} />
          <Text style={styles.reasonText}>{gate.reason}: go to the first ›</Text>
        </TouchableOpacity>
      ) : null}
      <Text style={[formStyles.meta, { marginTop: 8 }]}>Saved on this phone as you go. Open the sections in any order.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  barContent: { paddingHorizontal: 12, paddingVertical: 8, gap: 8, alignItems: 'center' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: FORM_COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 40,
    backgroundColor: '#FFFFFF',
  },
  chipOn: { borderColor: FORM_COLORS.brand, borderWidth: 2, backgroundColor: '#E8F4F1' },
  chipText: { fontSize: 13, fontWeight: '600', color: FORM_COLORS.text, maxWidth: 180 },
  chipTextOn: { color: FORM_COLORS.brand, fontWeight: '800' },
  banner: { backgroundColor: '#E8F4F1', borderColor: '#B5DDD3', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bannerTitle: { fontSize: 12, fontWeight: '800', color: FORM_COLORS.brand, textTransform: 'uppercase' },
  bannerText: { fontSize: 13, color: '#005A4A', marginTop: 4, lineHeight: 18 },
  bannerDetail: { fontSize: 12, color: '#005A4A', marginTop: 4 },
  issues: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10, paddingVertical: 6, alignSelf: 'flex-start' },
  reasonText: { color: FORM_COLORS.error, fontWeight: '700', fontSize: 13 },
});
