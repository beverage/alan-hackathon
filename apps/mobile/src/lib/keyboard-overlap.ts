// screenY and the measured sheet use window coordinates. A resized Android window
// already ends at the keyboard, while an overlaid iOS keyboard covers part of the sheet.
export function keyboardOverlap(top: number, height: number, keyboardTop: number) {
  return Math.max(0, Math.min(height, top + height - keyboardTop));
}
