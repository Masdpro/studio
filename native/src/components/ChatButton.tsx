import { router, usePathname } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGet } from '@/lib/query';
import { useSession } from '@/lib/session';
import { useSide } from '@/lib/side';
import { useScrolling } from '@/lib/scroll-activity';
import { tap } from './ui';

// Screens with the bottom tab bar (the button sits just above it there).
const WITH_TABS = new Set(['/', '/activity', '/cart', '/account', '/vendor']);
// Screens where a chat button would get in the way (chats themselves, sign-in, paying).
const HIDDEN = [/^\/chat/, /^\/messages\//, /^\/sign-in/, /^\/register/, /^\/checkout/, /^\/welcome/, /^\/setup/, /^\/get-started/, /^\/auth/, /^\/pin-setup/];

/**
 * The chat button that floats on every screen: messages and Help & support. It is see-through, slips
 * aside while you scroll so it never sits on a button you want, and a dot shows unread messages.
 */
export function ChatButton() {
  const path = usePathname();
  const { user } = useSession();
  const { c, side } = useSide();
  const insets = useSafeAreaInsets();
  const hidden = HIDDEN.some((r) => r.test(path));
  const scrolling = useScrolling();
  const away = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(away, { toValue: scrolling ? 1 : 0, useNativeDriver: Platform.OS !== 'web', speed: 16, bounciness: scrolling ? 0 : 8 }).start();
  }, [scrolling, away]);
  const notes = useGet<{ unread: number }>(['messages-unread'], user && !hidden ? '/api/messages' : null, { refetchInterval: 30000 });
  const support = useGet<{ unread: number }>(['support-unread'], user && !hidden ? '/api/support/ticket?peek=1' : null, { refetchInterval: 30000 });
  if (hidden) return null;
  // Just above the floating tab bar (68 tall, sitting max(inset, 12) + 4 off the bottom), else low on the right.
  const bottom = WITH_TABS.has(path) ? 68 + Math.max(insets.bottom, 12) + 4 + 12 : insets.bottom + 96;
  const unread = (notes.data?.unread ?? 0) + (support.data?.unread ?? 0) > 0;
  return (
    <Animated.View pointerEvents={scrolling ? 'none' : 'box-none'} style={{ position: 'absolute', right: 14, bottom, opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ translateX: away.interpolate({ inputRange: [0, 1], outputRange: [0, 72] }) }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? 'Chat and help, new messages' : 'Chat and help'}
        hitSlop={8}
        onPress={() => { tap(); router.push('/chat'); }}
        style={({ pressed }) => ({
          width: 50,
          height: 50,
          borderRadius: 25,
          alignItems: 'center',
          justifyContent: 'center',
          // See-through, so it never fully covers what's underneath.
          backgroundColor: side === 'shop' ? 'rgba(255,143,102,0.55)' : 'rgba(214,218,224,0.55)',
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.55)',
          opacity: pressed ? 0.95 : 0.85,
          transform: [{ scale: pressed ? 0.94 : 1 }],
        })}
      >
        <MessageCircle color={side === 'shop' ? '#ffffff' : '#0b0d13'} size={24} strokeWidth={2.2} />
        {unread ? <Animated.View style={{ position: 'absolute', top: 9, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: c.danger, borderWidth: 2, borderColor: '#ffffff' }} /> : null}
      </Pressable>
    </Animated.View>
  );
}
