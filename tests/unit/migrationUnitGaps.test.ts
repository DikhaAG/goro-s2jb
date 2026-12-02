import { describe, expect, it } from "vitest";
import {
  compressRowNumbers,
  formatRowRanges,
  summarizeUnitGaps,
  unknownUnitRawRowData,
} from "@/lib/migrationUnitGaps";
import { readUnitAddIntent } from "@/components/admin/units/unitRows";

const up3s = [
  { id: "up3-plg", name: "UP3 PALEMBANG", code: "UP3_PLG" },
  { id: "up3-lht", name: "UP3 LAHAT", code: "UP3_LHT" },
];
const ulps = [
  { id: "ulp-pb", name: "ULP PANGKALAN BALAI", code: "ULP_PB", up3Id: "up3-plg" },
  { id: "ulp-lht", name: "ULP LAHAT", code: "ULP_LHT", up3Id: "up3-lht" },
  { id: "ulp-tj", name: "ULP TANJUNG SAKTI", code: "ULP_TJS", up3Id: "up3-lht" },
];

function row(rowNumber: number, up3Name: string, ulpName: string) {
  return { rowNumber, rawRowData: unknownUnitRawRowData({ up3Name, ulpName, playstoreReviewerName: "x" }) };
}

describe("compressRowNumbers / formatRowRanges", () => {
  it("collapses consecutive rows into ranges", () => {
    expect(compressRowNumbers([35, 33, 34, 40, 42, 41, 50])).toEqual([
      [33, 35],
      [40, 42],
      [50, 50],
    ]);
  });

  it("names the remaining ranges instead of listing them all", () => {
    const ranges = compressRowNumbers([1, 3, 5, 7, 9, 11]);
    expect(formatRowRanges(ranges, 3)).toBe("#1, #3, #5 dan 3 rentang lain");
    expect(formatRowRanges([[33, 87]])).toBe("#33–#87");
  });
});

describe("summarizeUnitGaps", () => {
  it("groups skipped rows per unit and tells a missing ULP from a missing UP3", () => {
    const rows = [
      ...[33, 34, 35, 36].map((n) => row(n, "UP3 LAHAT", "ULP PAGAR ALAM")),
      row(90, "UP3 MUARA ENIM", "ULP BATURAJA"),
    ];

    const summary = summarizeUnitGaps(rows, up3s, ulps);

    expect(summary.totalRows).toBe(5);
    expect(summary.gaps).toHaveLength(2);
    expect(summary.gaps[0]).toMatchObject({
      up3Name: "UP3 LAHAT",
      ulpName: "ULP PAGAR ALAM",
      status: "ULP_MISSING",
      registeredUp3: { id: "up3-lht", name: "UP3 LAHAT" },
      rowCount: 4,
      rowRanges: [[33, 36]],
    });
    expect(summary.gaps[1]).toMatchObject({
      up3Name: "UP3 MUARA ENIM",
      status: "UP3_AND_ULP_MISSING",
      registeredUp3: null,
    });
  });

  it("matches a UP3 typed without its prefix or with odd spacing", () => {
    const summary = summarizeUnitGaps([row(2, "lahat", "ULP PAGAR ALAM")], up3s, ulps);
    expect(summary.gaps[0].registeredUp3?.id).toBe("up3-lht");
  });

  it("treats spelling variants of one ULP as one gap", () => {
    const summary = summarizeUnitGaps(
      [row(2, "UP3 LAHAT", "ULP PAGAR ALAM"), row(3, "UP3 LAHAT", "pagar alam"), row(4, "UP3 LAHAT", "ULP PAGARALAM")],
      up3s,
      ulps
    );
    expect(summary.gaps).toHaveLength(1);
    expect(summary.gaps[0].rowCount).toBe(3);
    expect(summary.gaps[0].ulpName).toBe("ULP PAGAR ALAM");
  });

  it("reports a ULP that was added after the import so the file can be uploaded again", () => {
    const summary = summarizeUnitGaps([row(2, "UP3 LAHAT", "ULP PAGAR ALAM")], up3s, [
      ...ulps,
      { id: "ulp-pga", name: "ULP PAGAR ALAM", code: "ULP_PGA", up3Id: "up3-lht" },
    ]);
    expect(summary.gaps[0].status).toBe("ULP_ADDED_SINCE");
  });

  it("offers registered ULPs with a near-identical name as a possible typo", () => {
    const summary = summarizeUnitGaps([row(2, "UP3 LAHAT", "ULP TANJUNG SAKTY")], up3s, ulps);
    expect(summary.gaps[0].similarUlps).toEqual([{ name: "ULP TANJUNG SAKTI", up3Name: "UP3 LAHAT" }]);
  });

  it("does not offer unrelated names", () => {
    const summary = summarizeUnitGaps([row(2, "UP3 LAHAT", "ULP PAGAR ALAM")], up3s, ulps);
    expect(summary.gaps[0].similarUlps).toEqual([]);
  });

  it("reads rows logged before the unit names were stored separately", () => {
    const legacy = {
      rowNumber: 7,
      rawRowData: JSON.stringify({ reviewer: "x", unit: "UP3 LAHAT / ULP PAGAR ALAM" }),
    };
    const summary = summarizeUnitGaps([legacy], up3s, ulps);
    expect(summary.gaps[0]).toMatchObject({ up3Name: "UP3 LAHAT", ulpName: "ULP PAGAR ALAM", status: "ULP_MISSING" });
  });

  it("returns nothing when no row was skipped for its unit", () => {
    expect(summarizeUnitGaps([], up3s, ulps)).toEqual({ totalRows: 0, gaps: [] });
  });
});

describe("readUnitAddIntent", () => {
  it("reads the add-unit link the migration page builds", () => {
    expect(readUnitAddIntent({ tambah: "ulp", up3: "up3-lht", nama: "ULP PAGAR ALAM" })).toEqual({
      type: "ulp",
      up3Id: "up3-lht",
      name: "ULP PAGAR ALAM",
      ulpName: undefined,
    });
    expect(readUnitAddIntent({ tambah: "up3", nama: "UP3 MUARA ENIM", ulp: "ULP BATURAJA" })).toMatchObject({
      type: "up3",
      name: "UP3 MUARA ENIM",
      ulpName: "ULP BATURAJA",
    });
  });

  it("ignores anything that is not an add request", () => {
    expect(readUnitAddIntent({})).toBeNull();
    expect(readUnitAddIntent({ tambah: "hapus", nama: "x" })).toBeNull();
  });
});
