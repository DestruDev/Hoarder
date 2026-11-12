import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { FEED_FILTER_OPTIONS, isFeedFilterSelected, toggleFeedFilter } from '@/lib/media-search';

import { useMediaSearch } from './context';

// The Feed tab's filter dropdown.

export function FeedFilterDropdown({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { feedFilter, setFeedFilter } = useMediaSearch();

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1 }}>
        <Pressable
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: insets.top + 44,
            right: 12 + insets.right,
            minWidth: 188,
            backgroundColor: colors.searchBarBackground,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: 10,
            overflow: 'hidden',
          }}>
          {FEED_FILTER_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setFeedFilter(toggleFeedFilter(feedFilter, option.value))}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                paddingHorizontal: 16,
                paddingVertical: 14,
              }}>
              <Text style={{ flex: 1 }}>{option.label}</Text>
              {isFeedFilterSelected(feedFilter, option.value) ? (
                <Ionicons name="checkmark" size={18} color={colors.text} />
              ) : null}
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}
