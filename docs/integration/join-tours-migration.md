# Join Tours: consolidation into the shared tour system

Owner: Marketing assignment, with Program Master (programs and departures) and Booking & Ops (delivery).

## Production facts (read-only, 26 Dec 2026 ~04:45 Bangkok)

| Record | Count | Source |
|---|---|---|
| Website trips with `kind = "Join Tour"` | 14 | `website_content` |
| Confirmed trip types (`trip_types`) | 0 | D1 |
| Departure links (`project_trip_links`) | 0 | D1 |
| Departure settings (`project_departures`) | 0 | D1 |
| Registered interest (`website_requests` with kind `interest`) | 0 | D1 |
| Join Tour bookings | 15: all expired, cancelled or pending; **none paid** | `website_orders` |
| Marketing Join Tour projects | 13, as reported by the user (not re-verified) | Studio "Project" sheet |

The 13 Marketing Join Tour projects (PRJ025 to PRJ031 and others) are **not linked** to any website trip or departure. Each one is a separate Studio project per departure date. Bookings exist only for these dates:
- Chulabhorn Phatthana 9: 23 Jan;
- Chulabhorn Phatthana 12: 9 Jan;
- Mae Sa Noi: 25 Dec;
- Doi Tung Starry Night: 28 Jan.

None of them is paid.

## Mapping (to be confirmed against the Studio sheet)

| Studio project | Program (trip slug) | Departure | Status |
|---|---|---|---|
| PRJ025 Chulabhorn Phatthana 12 (9–11 Jan) | `join-tour-ban-chulabhorn-phatthana-12-from-jungle-to-peace-3-days-2-nights` | 2027-01-09 | Proposed |
| PRJ027 Chulabhorn Phatthana 9 (23–25 Jan) | `join-tour-chulabhorn-phatthana-9-community-based-tourism-nature-mist-and-forest-adventure` | 2027-01-23 | Proposed |
| PRJ026 Mae Sa Noi (22 Jan) | `join-tour-mae-sa-noi-dong-seng-sacred-forest` | 2027-01-22 | Proposed |
| PRJ028 Mae Sa Noi (12 Feb) | same program | 2027-02-12 | Proposed |
| PRJ031 Mae Sa Noi (26 Feb) | same program | 2027-02-26 | Proposed |
| The other 8 | not read yet | — | **Blocked:** needs a signed-in Studio read |

These rows are **proposals only**, matched from the titles and dates the user gave. Per the brief, no match is applied on name or date alone. Each one must be confirmed from the project's own departure date field.

## Migration path (existing tools first)

1. Apply the 24 Dec trip types: Website › Trips › "Bring existing trips onto Projects" › tick the approved trips › Apply. This is audited and never overwrites, and an unticked trip keeps no type (Doi Tung stays unticked per the 26 Dec approval).
2. Run the same dry run. It lists "Join Tour Projects without a trip" from the Studio sheet. Link each one from its Departure panel; that writes `project_trip_links` (type join, slug and date) with the actor.
3. Set the seats and booking deadline on each departure (`project_departures`).
4. Only then: add the Studio departure overlay, the filters and "Related experiences"; archive the per-departure Marketing projects (marked migrated, never deleted); remove the Join Tours project category.

Steps 1–3 use screens that already exist and need a signed-in Sales or admin user. Step 4 has not been built: it changes Studio, which runs live Meta publishing, and it must not be rushed.

## Not done in the 26 Dec release

Nothing below was archived, removed, relinked or rescheduled:
- Studio overlay, program and departure filters, Join Tours saved view;
- "Related experiences", "Experiences to promote" and review notices;
- archiving the legacy projects and removing the menu.
