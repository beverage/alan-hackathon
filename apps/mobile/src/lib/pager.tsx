// The member's pages side by side, swiped left and right (Home · Feed · Settings). A horizontal ScrollView that pages,
// so no native module and no rebuild. The labels in the header can be tapped too: for VoiceOver, and for anyone who
// doesn't think to swipe. Owner: screens.
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Stack, router } from "expo-router";
import { Pressable, ScrollView, Text, View, type ScrollViewInstance } from "react-native";
import { useReduceMotion } from "./toy.tsx";
import { Mascot } from "./mascot.tsx";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { theme } from "./ui.tsx";

/** Pages with a pinned footer can raise the floating mascot by the footer height. */
export type Page = { label: string; dot?: boolean; mascot?: boolean; mascotBottomOffset?: number; render: (visible: boolean) => ReactNode };

const GoTo = createContext<((page: number) => void) | null>(null);
/** Inside the pager: a function that turns to a page. Null on a screen opened on its own. */
export const usePager = () => useContext(GoTo);

/** `companion`: the companion is not a page. Its figure stands at the lower right and a tap opens it as a sheet. */
export function Pager({ pages, start = 0, companion }: { pages: Page[]; start?: number; companion?: { hasSomething: boolean } }) {
  const ref = useRef<ScrollViewInstance>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [page, setPage] = useState(start);
  const still = useReduceMotion();
  const { bottom } = useSafeAreaInsets();
  const go = (i: number) => {
    setPage(i);
    if (size) ref.current?.scrollTo({ x: i * size.width, animated: !still });
  };

  return (
    <GoTo.Provider value={go}>
      {/* No back to the picker (the Settings page switches profile), and no edge swipe fighting the pages. */}
      <Stack.Screen
        options={{
          headerTitle: () => <Labels pages={pages} page={page} onPick={go} />,
          headerBackVisible: false,
          gestureEnabled: false,
        }}
      />
      <View style={{ flex: 1 }} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        {size && (
          <ScrollView
            ref={ref}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyboardDismissMode="on-drag"
            contentOffset={{ x: start * size.width, y: 0 }}
            onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / size.width))}
          >
            {pages.map((p, i) => (
              <View key={p.label} style={{ width: size.width, height: size.height }}>
                {p.render(page === i)}
              </View>
            ))}
          </ScrollView>
        )}
        {companion && pages[page]?.mascot && (
          <View style={{ position: "absolute", right: 16, bottom: Math.max(bottom, 12) + 12 + (pages[page]?.mascotBottomOffset ?? 0) }}>
            <Mascot size={64} hasSomething={companion.hasSomething} onPress={() => router.push("/companion")} />
          </View>
        )}
      </View>
    </GoTo.Provider>
  );
}

function Labels({ pages, page, onPick }: { pages: Page[]; page: number; onPick: (i: number) => void }) {
  const c = theme.color;
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 18 }}>
      {pages.map((p, i) => {
        const on = i === page;
        return (
          <Pressable
            key={p.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={p.dot ? `${p.label}, has something to say` : p.label}
            hitSlop={12}
            onPress={() => onPick(i)}
            style={{ flexDirection: "row", alignItems: "flex-start", gap: 3 }}
          >
            <Text
              style={{
                fontFamily: theme.font.family,
                fontSize: theme.font.size.lead,
                fontWeight: on ? theme.font.weight.heavy : theme.font.weight.semibold,
                color: on ? c.text : c.textTertiary,
              }}
            >
              {p.label}
            </Text>
            {p.dot && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.dot, marginTop: 2 }} />}
          </Pressable>
        );
      })}
    </View>
  );
}
