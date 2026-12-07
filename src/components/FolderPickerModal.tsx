import React from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { colors } from '../theme/colors';
import type { AudioFolder } from '../services/audioLibrary';

interface FolderPickerModalProps {
  visible: boolean;
  folders: AudioFolder[];
  loading: boolean;
  selectedFolder: string | null;
  onClose: () => void;
  onSelect: (folder: string | null) => void;
  onRefresh: () => void;
}

interface FolderRowProps {
  title: string;
  subtitle: string;
  active: boolean;
  onPress: () => void;
}

function FolderRow({ title, subtitle, active, onPress }: FolderRowProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, active && styles.rowTitleActive]}
          numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <View style={[styles.check, active && styles.checkActive]}>
        {active ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

export default function FolderPickerModal({
  visible,
  folders,
  loading,
  selectedFolder,
  onClose,
  onSelect,
  onRefresh,
}: FolderPickerModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.backdropFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headerRow}>
            <Text style={styles.title}>Folder to scan</Text>
            <Pressable onPress={onRefresh} hitSlop={8}>
              <Text style={styles.action}>
                {loading ? 'Refreshing…' : 'Refresh'}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.subtitle}>
            Only songs inside the chosen folder (and its subfolders) will be
            scanned.
          </Text>

          <FlatList
            data={folders}
            keyExtractor={item => item.path}
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <FolderRow
                title="All folders"
                subtitle="Scan every audio file on the device"
                active={selectedFolder === null}
                onPress={() => onSelect(null)}
              />
            }
            renderItem={({ item }) => (
              <FolderRow
                title={item.name}
                subtitle={`${item.count} ${
                  item.count === 1 ? 'song' : 'songs'
                }  •  ${item.path}`}
                active={selectedFolder === item.path}
                onPress={() => onSelect(item.path)}
              />
            )}
            ListEmptyComponent={
              loading ? (
                <ActivityIndicator
                  color={colors.primary}
                  style={styles.loading}
                />
              ) : (
                <Text style={styles.empty}>No folders with audio found.</Text>
              )
            }
          />

          <Pressable onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  backdropFill: {
    flex: 1,
  },
  sheet: {
    maxHeight: '80%',
    backgroundColor: colors.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 24,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  action: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    paddingHorizontal: 20,
    marginTop: 6,
  },
  listContent: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
    flexGrow: 1,
  },
  list: {
    flexShrink: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  rowPressed: {
    backgroundColor: colors.surface,
  },
  rowText: {
    flex: 1,
    marginRight: 12,
  },
  rowTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  rowTitleActive: {
    color: colors.primary,
  },
  rowSubtitle: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 3,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkMark: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 16,
  },
  loading: {
    marginTop: 32,
  },
  empty: {
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 32,
    fontSize: 14,
  },
  closeButton: {
    marginHorizontal: 20,
    marginTop: 8,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  closeText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
});
