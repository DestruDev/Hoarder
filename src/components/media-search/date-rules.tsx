import Ionicons from '@expo/vector-icons/Ionicons';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';
import { DATE_OPERATORS, type DateRule } from '@/lib/media-search';
import { WheelPicker, type WheelOption } from '@/components/score-picker';

// Date rules in the filter sheet: the rule cards and the wheel picker popup.

export type DateField = 'year' | 'month' | 'day';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const DATE_FIELD_TITLES: Record<DateField, string> = { year: 'Year', month: 'Month', day: 'Day' };

export const DATE_FIELD_OPTIONS: Record<DateField, WheelOption<number | null>[]> = {
  year: Array.from({ length: new Date().getFullYear() + 6 - 1900 }, (_, index) => {
    const year = 1900 + index;
    return { value: year, label: String(year), key: String(year) };
  }),
  month: [
    { value: null, label: 'Any month', key: 'any' },
    ...MONTH_NAMES.map((name, index) => ({
      value: index + 1,
      label: `${index + 1} (${name})`,
      key: String(index + 1),
    })),
  ],
  day: [
    { value: null, label: 'Any day', key: 'any' },
    ...Array.from({ length: 31 }, (_, index) => ({
      value: index + 1,
      label: String(index + 1),
      key: String(index + 1),
    })),
  ],
};

export function setDateRuleField(rule: DateRule, field: DateField, value: number | null): DateRule {
  switch (field) {
    case 'year':
      return { ...rule, year: value ?? rule.year };
    case 'month':
      return { ...rule, month: value, day: value == null ? null : rule.day };
    case 'day':
      return { ...rule, day: value };
  }
}

export function formatDateRule(rule: DateRule): string {
  const month = rule.month == null ? '' : ` ${MONTH_NAMES[rule.month - 1]}`;
  const day = rule.month == null || rule.day == null ? '' : ` ${rule.day}`;
  return `${rule.operator} ${rule.year}${month}${day}`;
}

export function DateRuleCard({
  rule,
  onChange,
  onRemove,
  onPick,
}: {
  rule: DateRule;
  onChange: (rule: DateRule) => void;
  onRemove: () => void;
  onPick: (field: DateField) => void;
}) {
  const colors = useColors();
  return (
    <View
      style={{
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 12,
        padding: 10,
        gap: 10,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {DATE_OPERATORS.map((operator) => {
          const selected = rule.operator === operator;

          return (
            <Pressable
              key={operator}
              onPress={() => onChange({ ...rule, operator })}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={{
                flex: 1,
                alignItems: 'center',
                paddingVertical: 6,
                borderRadius: 8,
                borderWidth: 1,
                borderColor: selected ? colors.text : 'transparent',
                backgroundColor: selected ? colors.searchBarBackground : 'transparent',
              }}>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: selected ? '700' : '400',
                  color: selected ? colors.text : colors.textMuted,
                }}>
                {operator}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={onRemove}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Remove release date"
          style={{ paddingHorizontal: 6 }}>
          <Ionicons name="trash-outline" size={20} color={colors.textMuted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <DateFieldButton label={String(rule.year)} onPress={() => onPick('year')} />
        <DateFieldButton
          label={rule.month == null ? 'Any month' : `${rule.month} (${MONTH_NAMES[rule.month - 1]})`}
          onPress={() => onPick('month')}
        />
        <DateFieldButton
          label={rule.month == null || rule.day == null ? 'Any day' : String(rule.day)}
          disabled={rule.month == null}
          onPress={() => onPick('day')}
        />
      </View>
    </View>
  );
}

function DateFieldButton({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={{
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: colors.searchBarBackground,
        borderColor: colors.border,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 10,
        opacity: disabled ? 0.4 : 1,
      }}>
      <Text style={{ flex: 1 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
        {label}
      </Text>
      <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
    </Pressable>
  );
}

export function WheelPickerModal<T>({
  title,
  visible,
  options,
  value,
  onChange,
  onClose,
}: {
  title: string;
  visible: boolean;
  options: WheelOption<T>[];
  value: T;
  onChange: (value: T) => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal supportedOrientations={['portrait', 'landscape']} visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Close ${title.toLowerCase()} picker`}
          onPress={onClose}
          style={{
            position: 'absolute',
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: colors.overlay,
          }}
        />
        <View
          style={{
            backgroundColor: colors.inputBackground,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
            borderColor: colors.border,
            borderWidth: 1,
            borderBottomWidth: 0,
            paddingLeft: 16 + insets.left,
            paddingRight: 16 + insets.right,
            paddingTop: 16,
            paddingBottom: Math.max(insets.bottom, 16),
            gap: 10,
          }}>
          <Text style={{ fontSize: 18 }}>{title}</Text>
          {visible ? (
            <WheelPicker
              options={options}
              value={value}
              onChange={onChange}
              onSelect={onClose}
              fontSize={22}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
