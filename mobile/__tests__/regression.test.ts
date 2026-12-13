declare const require: any;
declare const __dirname: string;
const fs = require('fs');
const path = require('path');
import { DRAG_MARGIN, clampPct, dragPosition } from '../src/lib/storyFx';

const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('story overlay dragging', () => {
  it('moves by the finger delta in percent of the frame', () => {
    expect(dragPosition({ x: 50, y: 50 }, 26, 0, 260, 462)).toEqual({ x: 60, y: 50 });
    expect(dragPosition({ x: 50, y: 50 }, 0, 46.2, 260, 462)).toEqual({ x: 50, y: 60 });
  });
  it('keeps stickers inside the visible area', () => {
    expect(dragPosition({ x: 90, y: 90 }, 999, 999, 260, 462)).toEqual({ x: 100 - DRAG_MARGIN, y: 100 - DRAG_MARGIN });
    expect(dragPosition({ x: 10, y: 10 }, -999, -999, 260, 462)).toEqual({ x: DRAG_MARGIN, y: DRAG_MARGIN });
    expect(clampPct(50)).toBe(50);
  });
  it('ignores a zero-size frame instead of producing NaN', () => {
    expect(dragPosition({ x: 40, y: 40 }, 10, 10, 0, 0)).toEqual({ x: 40, y: 40 });
  });
  it('is stable across consecutive moves (always relative to the start position)', () => {
    const start = { x: 30, y: 30 };
    const a = dragPosition(start, 13, 0, 260, 462);
    const b = dragPosition(start, 26, 0, 260, 462);
    expect(b.x - start.x).toBeCloseTo(2 * (a.x - start.x));
  });
  // Static guards for the cause of the original bug (the gesture was re-created on every render and the ScrollView stole it).
  it('creates the PanResponder once per item, refuses termination, and locks the parent scroll while dragging', () => {
    const src = read('src/components/StoryOverlayLayer.tsx');
    expect(src).toMatch(/PanResponder\.create\([\s\S]*\)\)\.current/);
    expect(src).not.toMatch(/useMemo\(\(\) => PanResponder/);
    expect(src).toMatch(/onPanResponderTerminationRequest: \(\) => false/);
    expect(src).toMatch(/onDragState\?\.\(true\)/);
    expect(read('app/story/new.tsx')).toMatch(/scrollEnabled=\{!dragging\}/);
  });
});

/** React throws "Rendered more hooks than during the previous render" when a hook sits after an early return. */
function hooksAfterEarlyReturn(file: string) {
  const lines = read(file).split('\n');
  let firstReturn = -1; const bad: number[] = [];
  lines.forEach((l: string, i: number) => {
    if (/^(export )?(default )?function /.test(l)) firstReturn = -1;
    if (firstReturn < 0 && /^ {2}if \(.*\) return\b/.test(l)) firstReturn = i;
    else if (firstReturn >= 0 && /^ {2}(const \[.*\] = use(State|Ref|Reducer)|use(Effect|Callback|Memo|FocusEffect|LayoutEffect)\()/.test(l)) bad.push(i + 1);
  });
  return bad;
}
describe('profile screen hooks order (profile tab crash)', () => {
  it.each(['src/components/ProfileView.tsx', 'src/components/HighlightsRow.tsx', 'app/(tabs)/profile.tsx', 'app/profile/[id].tsx', 'app/highlight/edit.tsx', 'app/post/new.tsx', 'app/story/new.tsx'])('%s has no hook after an early return', (f) => {
    expect(hooksAfterEarlyReturn(f)).toEqual([]);
  });
  it('the guard really detects the old bug', () => {
    const lines = ['  const [a] = useState(1);', '  if (!a) return null;', '  const [b, setB] = useState(2);'];
    let first = -1; const bad: number[] = [];
    lines.forEach((l, i) => { if (first < 0 && /^ {2}if \(.*\) return\b/.test(l)) first = i; else if (first >= 0 && /const \[.*\] = useState/.test(l)) bad.push(i); });
    expect(bad).toEqual([2]);
  });
});
