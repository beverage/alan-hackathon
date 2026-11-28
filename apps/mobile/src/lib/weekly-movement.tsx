import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { usePrivateSteps } from "./private-steps.tsx";
import { lastWeek, localDay } from "./step-history.ts";
import { Body, Button, Card, Heading, Muted, Row, theme } from "./ui.tsx";

export function WeeklyMovement() {
  const { days, enabled, ready, message, toggle } = usePrivateSteps();
  const [selected, setSelected] = useState("");
  const week = lastWeek(new Date());
  const today = localDay(week[6]!);
  const selectedDay = week.some(d => localDay(d) === selected) ? selected : today;
  const max = Math.max(1, ...week.map(d => days[localDay(d)] ?? 0));
  const recorded = week.map(d => days[localDay(d)]).filter((v): v is number => v != null);
  return <Card tone="tint">
    <Heading>Your week in steps</Heading>
    <Muted>Only you · {week[0]!.toLocaleDateString(undefined, {month:"short",day:"numeric"})} – {week[6]!.toLocaleDateString(undefined, {month:"short",day:"numeric"})}</Muted>
    <Body>{selectedDay === today ? "Today" : selectedDay} · {days[selectedDay] == null ? "No steps recorded" : days[selectedDay].toLocaleString() + " steps"}</Body>
    <Row style={{ alignItems:"flex-end", gap:6 }}>{week.map(d => {
      const day = localDay(d), value = days[day], chosen = day === selectedDay;
      return <Pressable key={day} onPress={() => setSelected(day)} accessibilityRole="button" accessibilityState={{selected:chosen}}
        accessibilityLabel={day + ", " + (value == null ? "no steps recorded" : value + " steps")}
        style={{flex:1, alignItems:"center", paddingVertical:4}}>
        <View style={{height:62, width:"60%", justifyContent:"flex-end", backgroundColor:theme.color.surface, borderRadius:6}}>
          {value != null && <View style={{height:Math.max(3,62*value/max), borderRadius:6, backgroundColor:theme.color.primary}}/>}
        </View>
        <Text style={{color:chosen ? theme.color.primary : theme.color.textSecondary, fontWeight:chosen ? "700":"400"}}>{d.toLocaleDateString(undefined,{weekday:"narrow"})}</Text>
      </Pressable>;
    })}</Row>
    {recorded.length > 0 && <Muted>{recorded.reduce((sum, count) => sum + count, 0).toLocaleString()} steps across {recorded.length} recorded {recorded.length === 1 ? "day" : "days"}</Muted>}
    <Muted>Steps are saved on this device while the app is open.</Muted>
    {ready && <Button title={enabled ? "Pause step recording" : "Enable step recording"} onPress={() => void toggle()} />}
    {message ? <Muted>{message}</Muted> : null}
  </Card>;
}
