import React, { useState } from 'react';
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatHeading } from '@insite/shared';
import { GradientHeaderLayout } from '../common/GradientHeaderLayout';
import { FORM_COLORS, formStyles } from '../form/formStyles';
import { cardShadow, componentShadow, defaultColors } from '../../styles/commonStyles';
import { InSiteCamera } from './InSiteCamera';
import type { CameraCaptureResult } from './types';

export interface SiteEvidenceBatchSubmission {
  photos: CameraCaptureResult[];
  caption: string;
}

interface Props {
  visible: boolean;
  /** What the photos are for (a visit question, a defect, the site log). */
  title: string;
  onSubmit: (batch: SiteEvidenceBatchSubmission) => void;
  onClose: () => void;
}

export const SiteEvidenceCameraModal: React.FC<Props> = ({
  visible,
  title,
  onSubmit,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const [capturedPhotos, setCapturedPhotos] = useState<CameraCaptureResult[]>([]);
  const [isTakingPhoto, setIsTakingPhoto] = useState(true);
  const [caption, setCaption] = useState('');

  const resetAndClose = () => {
    setCapturedPhotos([]);
    setCaption('');
    setIsTakingPhoto(true);
    onClose();
  };

  const handlePhotoCaptured = (result: CameraCaptureResult) => {
    setCapturedPhotos((prev) => [...prev, result]);
    setIsTakingPhoto(false);
  };

  const handleRemovePhoto = (indexToRemove: number) => {
    setCapturedPhotos((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      if (next.length === 0) {
        setIsTakingPhoto(true);
      }
      return next;
    });
  };

  const handleSubmitBatch = () => {
    if (capturedPhotos.length === 0) return;
    onSubmit({
      photos: capturedPhotos,
      caption: caption.trim(),
    });
    setCapturedPhotos([]);
    setCaption('');
    setIsTakingPhoto(true);
  };

  const latestLocated = capturedPhotos.find((p) => p.gps);
  const latestGps = latestLocated?.gps;
  const latestHeading = latestLocated?.heading ? ` · ${formatHeading(latestLocated.heading.degrees)}` : '';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={resetAndClose}>
      {isTakingPhoto ? (
        <InSiteCamera
          captureType="shutter"
          geoTag={true}
          initialFacing="back"
          allowFlipCamera={true}
          allowFlashToggle={true}
          title={title}
          subtitle={
            capturedPhotos.length > 0
              ? `Adding photo #${capturedPhotos.length + 1} to current batch`
              : 'Live geotagged capture only'
          }
          onCapture={handlePhotoCaptured}
          onCancel={() => {
            if (capturedPhotos.length > 0) {
              // Return to batch review if user already captured at least one photo
              setIsTakingPhoto(false);
            } else {
              resetAndClose();
            }
          }}
        />
      ) : (
        <GradientHeaderLayout
          title={`Site photos (${capturedPhotos.length})`}
          subtitle={
            latestGps
              ? `Location: ${latestGps.latitude.toFixed(5)}, ${latestGps.longitude.toFixed(5)}${latestHeading}`
              : 'Captured offline · GPS pending'
          }
          rightAction={
            <TouchableOpacity onPress={resetAndClose} activeOpacity={0.7} style={styles.discardBtn}>
              <Text style={styles.discardText}>Discard</Text>
            </TouchableOpacity>
          }
          scrollable={false}
          contentContainerStyle={styles.reviewBody}
        >
          {/* Multi-Photo Grid Preview */}
          <ScrollView
            style={styles.gridScrollView}
            contentContainerStyle={styles.gridScroll}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.photoGrid}>
              {capturedPhotos.map((photo, index) => (
                <View
                  key={`${photo.capturedAt}-${index}`}
                  style={[
                    styles.gridTile,
                    capturedPhotos.length === 1 && styles.gridTileSingle,
                  ]}
                >
                  <Image
                    source={{ uri: photo.uri }}
                    style={styles.gridImage}
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    style={styles.removeTileBtn}
                    onPress={() => handleRemovePhoto(index)}
                    activeOpacity={0.8}
                    hitSlop={REMOVE_HIT_SLOP}
                    accessibilityLabel={`Remove photo ${index + 1}`}
                  >
                    <Text style={styles.removeTileText}>✕</Text>
                  </TouchableOpacity>
                  <View style={styles.angleBadge}>
                    <Text style={styles.angleBadgeText}>#{index + 1}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Add Another Angle / Photo Button */}
            <TouchableOpacity
              style={styles.addAnotherBtn}
              onPress={() => setIsTakingPhoto(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.addAnotherText}>+ Take another photo</Text>
            </TouchableOpacity>
          </ScrollView>

          {/* Shared Caption & Submit Footer */}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom + 12, 16) }]}>
            <Text style={styles.captionLabel}>
              Caption (optional)
            </Text>
            <TextInput
              style={styles.captionInput}
              value={caption}
              onChangeText={setCaption}
              placeholder="Describe what the photos show (e.g. invert slab rebar, north face)..."
              placeholderTextColor="#94A3B8"
              multiline
            />

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleSubmitBatch}
              activeOpacity={0.85}
            >
              <Text style={styles.submitBtnText}>
                Use {capturedPhotos.length === 1 ? 'this photo' : `these ${capturedPhotos.length} photos`}
              </Text>
            </TouchableOpacity>
          </View>
        </GradientHeaderLayout>
      )}
    </Modal>
  );
};

/** 36 pt circle + 4 pt slop on each side = a 44 pt touch target. */
const REMOVE_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

const styles = StyleSheet.create({
  reviewBody: {
    padding: 0,
    paddingBottom: 0,
    backgroundColor: defaultColors.background,
  },
  discardBtn: {
    minHeight: 44,
    minWidth: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  discardText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  gridScrollView: {
    flex: 1,
  },
  gridScroll: {
    padding: 20,
    gap: 14,
  },
  photoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  gridTile: {
    width: '48%',
    aspectRatio: 1,
    padding: 6,
    borderRadius: 16,
    backgroundColor: FORM_COLORS.card,
    borderWidth: 1,
    borderColor: defaultColors.border,
    position: 'relative',
    ...cardShadow,
  },
  gridTileSingle: {
    width: '100%',
    aspectRatio: 4 / 3,
  },
  gridImage: {
    width: '100%',
    height: '100%',
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
  },
  removeTileBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: defaultColors.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...componentShadow,
  },
  removeTileText: {
    color: FORM_COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  angleBadge: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: FORM_COLORS.brand,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  angleBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  addAnotherBtn: {
    ...formStyles.secondaryButton,
    minHeight: 48,
    alignItems: 'center',
    borderColor: FORM_COLORS.brand,
    backgroundColor: FORM_COLORS.card,
  },
  addAnotherText: {
    ...formStyles.secondaryButtonText,
    color: FORM_COLORS.brand,
    fontWeight: '700',
    fontSize: 14,
  },
  footer: {
    backgroundColor: FORM_COLORS.card,
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: FORM_COLORS.border,
    gap: 12,
  },
  captionLabel: {
    ...formStyles.label,
  },
  captionInput: {
    ...formStyles.input,
    marginTop: 0,
  },
  submitBtn: {
    ...formStyles.primaryButton,
    minHeight: 48,
  },
  submitBtnText: {
    ...formStyles.primaryButtonText,
  },
});
