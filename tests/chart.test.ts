import { describe, expect, it } from 'vitest';
import { BEAD_COLORS, makePattern } from '../src/export/pattern';
import { chartLayout, framePattern } from '../src/export/chart';

describe('printable bead chart frame', () => {
  it('crops to all occupied beads, including white and disconnected parts, with exactly five empty cells per edge', () => {
    const rgba = Array(8 * 7 * 4).fill(0);
    const bead = (x: number, y: number, color: number) => {
      const rgb = [1, 3, 5].map(i => parseInt(BEAD_COLORS[color].hex.slice(i, i + 2), 16));
      rgba.splice((y * 8 + x) * 4, 4, ...rgb, 255);
    };
    bead(2, 1, 0); bead(5, 1, 1); bead(2, 4, 2); bead(5, 4, 0);
    const source = makePattern(8, 7, rgba), original = structuredClone(source);
    const framed = framePattern(source);
    expect([framed.width, framed.height]).toEqual([14, 14]);
    expect(framed.cells[5 * 14 + 5]).toBe(0);
    expect(framed.cells[5 * 14 + 8]).toBe(1);
    expect(framed.cells[8 * 14 + 5]).toBe(2);
    expect(framed.cells[8 * 14 + 8]).toBe(0);
    expect(framed.cells[6 * 14 + 6]).toBeNull(); // An interior hole stays empty.
    expect(framed.cells.filter(color => color !== null)).toHaveLength(4);
    framed.cells.forEach((color, i) => {
      if (i % 14 < 5 || i % 14 >= 9 || Math.floor(i / 14) < 5 || Math.floor(i / 14) >= 9) expect(color).toBeNull();
    });
    expect(framed.counts).toEqual([2, 1, 1, 0, 0, 0, 0, 0, 0, 0]); expect(framed.total).toBe(4);
    expect(source).toEqual(original);
  });

  it('retains a one-bead H2 pattern at the source edge and lists only used bead colors', () => {
    const source = makePattern(1, 1, [254, 255, 255, 255]);
    const layout = chartLayout(source);
    expect([layout.pattern.width, layout.pattern.height]).toEqual([11, 11]);
    expect(layout.pattern.cells[5 * 11 + 5]).toBe(0);
    expect(layout.colors).toEqual([{ hex: '#FEFFFF', code: 'H2', count: 1 }]);
    expect(layout.colors.some(color => color.code === ('C7' as string))).toBe(false);
  });

  it('does not count the added frame or decoration in maximum-sized patterns', () => {
    const rgba = Array.from({ length: 256 * 256 }, () => [124, 196, 255, 255]).flat();
    const source = makePattern(256, 256, rgba), layout = chartLayout(source);
    expect([layout.pattern.width, layout.pattern.height]).toEqual([266, 266]);
    expect(layout.pattern.total).toBe(65536);
    expect(layout.pattern.counts).toEqual([0, 0, 65536, 0, 0, 0, 0, 0, 0, 0]);
    expect(layout.width).toBeLessThan(4400); expect(layout.height).toBeLessThan(4500);
  });

  it('reports an entirely transparent pattern instead of exporting a misleading empty grid', () => {
    expect(() => framePattern(makePattern(1, 1, [0, 0, 0, 0]))).toThrow('没有可导出的拼豆');
  });
});
