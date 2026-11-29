import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { VisitFormAnswerInput, VisitFormSnapshotBlock, VisitFormSnapshotField } from '@insite/shared';
import type { CaptureRecord } from '../../storage/captureStore';
import type { VoiceRecordingResult } from '../audio';
import { InfoCallout } from '../common';
import { answerFor, type FormIssue, type FormScreen, type PhoneCaptureFact, type PhotoSlot } from '../../utils/visitForm';
import { progressText, type IssueGroup } from '../../utils/formUiModel';
import { FormFieldCard } from './FormFieldCard';
import { FORM_COLORS, formStyles } from './formStyles';

/**
 * The pieces of a sectioned form (redesign R5c), shared by the visit form and the needs verification
 * form (needs pipeline wave 5): the header with progress, one section's questions and the review's
 * "To fix" card. Since 2026-11-27 the sections are tabs filled in any order (`FormTabs.tsx`: tab bar,
 * scope banner, review gate). Screens keep their own loading, drafts and captures; these only render.
 */

export function FormHeader({
  title,
  subtitle,
  backLabel,
  backA11yLabel,
  onBack,
  topInset,
  progress,
  onShowSections,
}: {
  title: string;
  subtitle?: string | null;
  backLabel: string;
  backA11yLabel: string;
  onBack: () => void;
  topInset: number;
  progress?: { done: number; total: number } | null;
  onShowSections?: () => void;
}) {
  return (
    <LinearGradient colors={['#00715D', '#005A4A', '#122F2A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.header, { paddingTop: Math.max(topInset + 8, 20) }]}>
      <TouchableOpacity onPress={onBack} accessibilityRole="button" accessibilityLabel={backA11yLabel}>
        <Text style={styles.closeText}>{backLabel}</Text>
      </TouchableOpacity>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      {progress ? (
        <>
          <View
            style={styles.progressTrack}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={progressText(progress.done, progress.total)}
            accessibilityValue={{ min: 0, max: progress.total, now: progress.done }}
          >
            <View style={[styles.progressFill, { width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }]} />
          </View>
          <View style={styles.headerRow}>
            <Text style={styles.subtitle}>{progressText(progress.done, progress.total)}</Text>
            {onShowSections ? (
              <TouchableOpacity onPress={onShowSections} accessibilityRole="button" accessibilityLabel="Show all sections">
                <Text style={styles.headerLink}>All sections</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </>
      ) : null}
    </LinearGradient>
  );
}

/** A form that cannot open (not on the phone, not ready): the reason and "Try again". */
export function FormBlockedView({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  return (
    <View style={styles.body}>
      <InfoCallout variant="warning" title={title} description={message} />
      {onRetry ? (
        <TouchableOpacity style={[formStyles.secondaryButton, { marginTop: 12, alignSelf: 'flex-start' }]} onPress={onRetry} accessibilityRole="button">
          <Text style={formStyles.secondaryButtonText}>Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export interface FormSectionHandlers {
  onValue: (path: string, value: VisitFormAnswerInput['value']) => void;
  onComment: (path: string, comment: string | null) => void;
  onTakePhoto: (field: VisitFormSnapshotField, slot: PhotoSlot, left: number) => void;
  onRetakePhoto: (field: VisitFormSnapshotField, slot: PhotoSlot, clientCaptureId: string) => void;
  onRemoveCapture: (path: string, clientCaptureId: string) => void;
  onPickFromSiteLog?: (field: VisitFormSnapshotField, slot: PhotoSlot) => void;
  onVoiceRecorded: (field: VisitFormSnapshotField, result: VoiceRecordingResult) => void;
  /** The officer left a question's text, number, date or comment input (validation timing, 2026-11-29). */
  onBlurField?: (path: string) => void;
}

/** One section: its title and description, then a card per question, then whether it is complete. */
export function FormSectionBody({
  screen,
  block,
  answers,
  issues,
  shownIssues,
  facts,
  captures,
  readOnly,
  timeZone,
  handlers,
  emptyText = 'This facility has no questions on this monitoring visit.',
  subtitle,
  children,
}: {
  screen: FormScreen;
  block: VisitFormSnapshotBlock;
  answers: VisitFormAnswerInput[];
  /** Every issue of the section (completeness). */
  issues: FormIssue[] | undefined;
  /** The issues to show on the questions (touched ones, or all once the officer asked); defaults to `issues`. */
  shownIssues?: FormIssue[];
  facts: Map<string, PhoneCaptureFact>;
  captures: Map<string, CaptureRecord>;
  readOnly: boolean;
  timeZone: string | null;
  handlers: FormSectionHandlers;
  emptyText?: string;
  /** A line under the title (a facility tab's work phase, a follow-up checks count). */
  subtitle?: string | null;
  /** Shown under the section's title, above its questions (e.g. the site's location card). */
  children?: React.ReactNode;
}) {
  return (
    <>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {screen.title}
      </Text>
      {subtitle ? <Text style={formStyles.unitTag}>{subtitle}</Text> : null}
      {screen.description ? <Text style={[formStyles.meta, { marginBottom: 8 }]}>{screen.description}</Text> : null}
      {screen.kind === 'FACILITY' && screen.units.length > 0 ? (
        <Text style={[formStyles.meta, { marginBottom: 8 }]}>
          Units: {screen.units.map((u) => (u.plannedQuantity !== null ? `${u.label} (${u.plannedQuantity}${u.quantityUnit ? ` ${u.quantityUnit}` : ''})` : u.label)).join(', ')}
        </Text>
      ) : null}
      {children}
      {screen.isEmpty && <InfoCallout variant="neutral" title="Nothing to answer" description={emptyText} />}

      {block.fields.map((field) => (
        <FormFieldCard
          key={field.path}
          field={field}
          block={block}
          answer={answerFor(answers, field.path)}
          issues={shownIssues ?? issues}
          facts={facts}
          captures={captures}
          readOnly={readOnly}
          timeZone={timeZone}
          onValue={handlers.onValue}
          onComment={handlers.onComment}
          onTakePhoto={handlers.onTakePhoto}
          onRetakePhoto={handlers.onRetakePhoto}
          onRemoveCapture={handlers.onRemoveCapture}
          onPickFromSiteLog={readOnly || !handlers.onPickFromSiteLog ? undefined : handlers.onPickFromSiteLog}
          onVoiceRecorded={handlers.onVoiceRecorded}
          onBlurField={handlers.onBlurField}
        />
      ))}

      {!readOnly && (
        <SectionCompleteness total={issues?.length ?? 0} shown={(shownIssues ?? issues)?.length ?? 0} />
      )}
    </>
  );
}

/**
 * Whether the section is complete. Issues nobody has been shown yet (nothing touched, no "show what
 * is incomplete") are counted in neutral words, not as errors (validation timing, 2026-11-29).
 */
function SectionCompleteness({ total, shown }: { total: number; shown: number }) {
  const color = total === 0 ? FORM_COLORS.ok : shown > 0 ? FORM_COLORS.error : FORM_COLORS.muted;
  const text = total === 0 ? 'This section is complete' : shown > 0 ? `${shown} thing${shown === 1 ? '' : 's'} to fix in this section` : 'Not complete yet';
  return (
    <Text style={[formStyles.meta, { color }]} accessibilityLiveRegion="polite">
      {text}
    </Text>
  );
}

/** The review's "To fix before you submit": issues per section, each section linking back to it. */
export function IssueGroupsCard({ groups, onGo }: { groups: IssueGroup[]; onGo: (screenKey: string) => void }) {
  if (groups.length === 0) return <Text style={[formStyles.okNote, { marginBottom: 10 }]}>✓ Every section is complete.</Text>;
  return (
    <View style={formStyles.card}>
      <Text style={formStyles.label} accessibilityRole="header">
        To fix before you submit
      </Text>
      {groups.map((g) => (
        <View key={g.screenKey} style={{ marginTop: 10 }}>
          {g.screenIndex !== null ? (
            <TouchableOpacity onPress={() => onGo(g.screenKey)} accessibilityRole="link" accessibilityLabel={`Go to section ${g.screenIndex + 1}, ${g.title}, ${g.issues.length} to fix`}>
              <Text style={styles.groupTitle}>
                Section {g.screenIndex + 1}: {g.title} ›
              </Text>
            </TouchableOpacity>
          ) : (
            <Text style={styles.groupTitle}>{g.title} (below)</Text>
          )}
          {g.issues.map((i, n) => (
            <Text key={`${i.path}-${i.code}-${i.unitId ?? ''}-${n}`} style={formStyles.error}>
              • {i.label === i.path ? i.message : `${i.label}: ${i.message}`}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Page and body styles shared by the form and review screens. */
export const formScreenStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: FORM_COLORS.page },
  body: { padding: 16 },
});

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 18 },
  closeText: { fontSize: 13, color: '#B5DDD3', fontWeight: '700', marginBottom: 8, paddingVertical: 4 },
  title: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: '#D7EEE8', marginTop: 4 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headerLink: { fontSize: 12, color: '#FFFFFF', fontWeight: '800', marginTop: 4, paddingVertical: 4, textDecorationLine: 'underline' },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 10, overflow: 'hidden' },
  progressFill: { height: 6, backgroundColor: '#FFFFFF' },
  body: { padding: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: FORM_COLORS.text, marginBottom: 6 },
  groupTitle: { fontSize: 13, fontWeight: '800', color: FORM_COLORS.brand, paddingVertical: 4 },
});
