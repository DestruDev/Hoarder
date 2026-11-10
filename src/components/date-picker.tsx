import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WheelPicker, type WheelOption } from '@/components/score-picker';
import { Text } from '@/components/themed';
import { useColors } from '@/components/theme-colors';

// Dates here are plain 'YYYY-MM-DD' strings ('' = not set), the same format the
// edit screen already validates and saves.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FIRST_YEAR = 1950;

type Parts = { year: number; month: number; day: number };

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function todayParts(): Parts {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

function parse(value: string): Parts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  const parts = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
  return parts.month >= 1 && parts.month <= 12 && parts.day >= 1 && parts.day <= daysInMonth(parts.year, parts.month)
    ? parts
    : null;
}

function format({ year, month, day }: Parts): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// "Mar 5, 2026", or null when the value isn't a date.
export function formatDateLabel(value: string): string | null {
  const parts = parse(value);
  return parts ? `${MONTHS[parts.month - 1]} ${parts.day}, ${parts.year}` : null;
}

function options(from: number, to: number, label: (value: number) => string): WheelOption<number>[] {
  return Array.from({ length: to - from + 1 }, (_, index) => {
    const value = from + index;
    return { value, label: label(value), key: String(value) };
  });
}

// A field that shows the date and opens month/day/year wheels when tapped.
// `optional` adds a Clear button (e.g. finish date).
export function DateField({
  label,
  value,
  onChange,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const shown = formatDateLabel(value);

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${shown ?? 'not set'}`}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.searchBarBackground,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 14,
        }}>
        <Text style={{ color: shown ? colors.text : colors.placeholder }}>{shown ?? 'Not set'}</Text>
        <Ionicons name="calendar-outline" size={18} color={colors.placeholder} />
      </Pressable>
      <DatePickerModal
        title={label}
        visible={open}
        value={value}
        optional={optional}
        onClose={() => setOpen(false)}
        onDone={(next) => {
          onChange(next);
          setOpen(false);
        }}
      />
    </>
  );
}

function DatePickerModal({
  title,
  visible,
  value,
  optional,
  onClose,
  onDone,
}: {
  title: string;
  visible: boolean;
  value: string;
  optional: boolean;
  onClose: () => void;
  onDone: (value: string) => void;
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
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.overlay }}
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
          {/* Mounted only while open, so the wheels start at the current value. */}
          {visible ? <DateWheels initial={value} optional={optional} onDone={onDone} /> : null}
        </View>
      </View>
    </Modal>
  );
}

function DateWheels({
  initial,
  optional,
  onDone,
}: {
  initial: string;
  optional: boolean;
  onDone: (value: string) => void;
}) {
  const colors = useColors();
  const [draft, setDraft] = useState<Parts>(() => parse(initial) ?? todayParts());

  const lastYear = Math.max(todayParts().year + 1, draft.year);
  const years = useMemo(() => options(FIRST_YEAR, lastYear, String), [lastYear]);
  const months = useMemo(() => options(1, 12, (month) => MONTHS[month - 1]), []);
  const dayCount = daysInMonth(draft.year, draft.month);
  const days = useMemo(() => options(1, dayCount, String), [dayCount]);

  // Keep the day valid when the month or year changes (e.g. Mar 31 -> Feb 28).
  function update(next: Partial<Parts>) {
    setDraft((current) => {
      const merged = { ...current, ...next };
      return { ...merged, day: Math.min(merged.day, daysInMonth(merged.year, merged.month)) };
    });
  }

  const buttonStyle = {
    flex: 1,
    backgroundColor: colors.searchBarBackground,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center' as const,
  };

  return (
    <>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <View style={{ flex: 1.2 }}>
          <WheelPicker options={months} value={draft.month} onChange={(month) => update({ month })} fontSize={22} />
        </View>
        <View style={{ flex: 1 }}>
          {/* Remount when the day count changes so the wheel's length matches. */}
          <WheelPicker key={dayCount} options={days} value={draft.day} onChange={(day) => update({ day })} fontSize={22} />
        </View>
        <View style={{ flex: 1.3 }}>
          <WheelPicker options={years} value={draft.year} onChange={(year) => update({ year })} fontSize={22} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {optional ? (
          <Pressable onPress={() => onDone('')} accessibilityRole="button" style={buttonStyle}>
            <Text style={{ color: colors.danger }}>Clear</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => onDone(format(draft))} accessibilityRole="button" style={buttonStyle}>
          <Text>Done</Text>
        </Pressable>
      </View>
    </>
  );
}
