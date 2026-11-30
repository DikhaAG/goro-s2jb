# 0003: Entry dates are WIB days, never in the future, and every row belongs to a known ULP

- **Status:** accepted
- **Date:** 2026-11-30

## Context

Laporan Capaian counts APPROVED reviews per ULP per WIB day (ADR-0002). Three gaps let rows land on the wrong day or the wrong ULP without any error:

1. Batch Migrasi parsed dates with the server's local timezone. Production runs in a UTC container, so a WIB evening timestamp moved to the next day. Slash timestamps were also read month-first (`02/07/2026 11:02` became 7 February), although every row of the Form Responses export is day-first.
2. An empty or unreadable date became "now", and an unknown ULP name became the first ULP in the table. Master data held 22 of the 46 ULPs in the reference workbook, so a real import would have filed about 40% of rows under one arbitrary ULP.
3. Intake trusted a client-supplied entry date, and nothing stopped a future date anywhere.

## Decision

1. Spreadsheet dates are day-first and read as WIB wall-clock time (`wibWallClock`), independent of the server timezone. An explicit offset (`Z`, `+07:00`) is kept as is.
2. The entry date may not be later than now. Batch Migrasi rejects rows whose entry date is missing, unreadable, or in the future, and logs the reason in the batch error log. Operator edits cannot move an entry date past today (WIB).
3. Intake ignores any client date: the server stamps `entryDate`, `timestamp`, and `createdAt` with the same instant when it receives the entry.
4. Batch Migrasi matches a ULP by name ignoring case, spacing, and the `ULP` prefix, takes the UP3 from the ULP's parent, and rejects rows whose ULP is not in master data. Laporan Capaian filters UP3 through the ULP, the same way it groups rows.
5. Master data holds the 7 UP3 and 46 ULP of the workbook's `note` and `LAPORAN BULANAN` sheets (migration `20261130000000_complete_uid_s2jb_units`).

## Consequences

- An import now reports rows it cannot place instead of placing them wrongly; the operator fixes the file or master data and re-imports those rows.
- A new ULP must be added to master data before its rows can be imported.
- The `/reports` page explains these rules in its "Cara kerja perhitungan" dialog; keep that text in step with this ADR and the code.
