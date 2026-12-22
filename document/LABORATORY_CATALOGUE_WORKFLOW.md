# Laboratory catalogue operating guide

## Two separate workflows

BloodLink supports both a synthetic development workflow and a real, governed workflow. They are deliberately isolated.

### A. Development/test simulation

This mode is for verifying UI, API, audit and independent-review mechanics. It creates three synthetic catalogue rows named `SIM_WORKFLOW_A`, `SIM_WORKFLOW_B` and `SIM_WORKFLOW_C`. Their descriptions explicitly say **NOT FOR CLINICAL USE**. They do not describe real laboratory procedures or result interpretation. Simulated results are also blocked from satisfying the component-processing gate, even if they are reviewed.

1. Use an isolated development/test database only.
2. Set `APP_ENV=development` and `DB_SEED_SIMULATED_LAB_CATALOGUE=true` in the repository-root `.env`.
3. Run `npm run db:migrate` to apply V017.
4. Run `npm run db:seed:simulated-lab-catalogue`.
5. Restart the backend and refresh the Laboratory workspace.
6. Select an entry whose label says `SIMULATED — NOT FOR CLINICAL USE`, enter an arbitrary synthetic run reference and synthetic result code, and verify that the independent-review workflow works.
7. When finished, set `DB_SEED_SIMULATED_LAB_CATALOGUE=false` and restart the backend. The rows remain tagged SIMULATED and are excluded from active catalogue and test-recording queries unless both development/test environment and the explicit flag are enabled.

The seed command refuses production, requires the explicit flag, and requires V017. Do not use this data for patient care, release decisions, compatibility, transfusion or clinical validation.

### B. Real laboratory catalogue

The real catalogue is specific to each blood-bank organization. The Blood Bank Super User can create and maintain drafts; the application does not ship invented clinical test definitions.

1. Obtain the blood bank's current, formally approved laboratory test catalogue and SOP documents from its laboratory/quality authority.
2. For each approved test, collect:
   - exact local test code;
   - official test name and scope/description;
   - whether it is required under the local approved policy;
   - protocol/SOP version;
   - effective-from date and, if applicable, effective-to date;
   - document-control or approval reference.
3. Sign in as the Blood Bank Super User and open **Blood Bank → Laboratory → Laboratory test catalogue → Add catalogue draft**.
4. Enter the exact values from the controlled documents and save the draft.
5. Review the entry and submit it. A submitted entry cannot be edited; create a corrected draft/version if it needs correction.
6. A different authorized person must sign in with the **Medical Officer** role, review the controlled source documents, and approve the entry using the official approval/document reference. The author cannot approve their own entry.
7. Once approved and within its effective dates, the entry appears in the approved-test selector for that blood bank.
8. Retire superseded entries when a new approved protocol takes effect. Keep the underlying controlled SOP in the blood bank's document-control system; BloodLink records its reference and the approval event.

### Permissions and separation of duties

- `BLOOD_BANK_SUPER_USER`: create, edit and submit organization-scoped catalogue drafts.
- `MEDICAL_OFFICER`: view the catalogue queue and independently approve/retire entries.
- `LAB_TECHNICIAN`: select active catalogue entries and record results under the existing laboratory permissions.
- The platform administrator does not gain clinical catalogue authority.
- Every create, edit, submit, approve and retire action is recorded in `lab_test_catalog_audit`.
- Approval requires a different user from the catalogue creator and a non-empty approval reference.

The Medical Officer demo account is `medical.officer@bloodbank.test`. In the disposable demo environment, use the demo password configured by the seed script. The catalogue approval permission is granted by V017.

## Catalogue entry worksheet

Use this as a preparation worksheet before entering anything into the application:

| Field | Source |
|---|---|
| Test code | Exact code in the laboratory's controlled catalogue |
| Test name | Exact approved test name |
| Description / scope | Approved catalogue/SOP description |
| Required by policy | Approved local policy |
| Protocol version | Controlled SOP version |
| Effective from / to | Approved document effective dates |
| Approval reference | Quality/document-control approval identifier |

Do not guess any of these fields. If the laboratory has not supplied an approved catalogue, leave real entries in draft or empty; continue UI testing with simulated data only.

## Important clinical boundary

BloodLink is a workflow and audit system, not a clinical decision-support engine. Catalogue activation does not itself validate test results or authorize component release. Clinical test procedures, result codes, interpretation, compatibility, component processing and release criteria must be defined and approved by qualified professionals under the applicable blood-bank policies and regulations.
