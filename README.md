# GazeStroop

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25268113.svg)](https://doi.org/10.5281/zenodo.25268113) [![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**An open-source web platform for multimodal Stroop experiments with synchronized eye tracking, pupillometry and NASA-TLX.**

GazeStroop administers a computerized Stroop paradigm and records, synchronized with each trial, the participant's behavioral, ocular and subjective responses. It implements five configurable conditions (Neutral, Word, Reverse Stroop, Color and Stroop) with balanced stimulus generation, and integrates with the **Gazepoint GP3** eye tracker through a small local bridge that translates the OpenGaze API to WebSocket. An administration panel lets researchers configure the protocol, audit sessions, visualize results and export datasets ready for statistical analysis and machine learning.

> GazeStroop is a **research instrument**. It does not perform any clinical or neuropsychological diagnosis.

![Architecture](docs/img/architecture.png)

## Features

- **Complete session protocol (10 steps):** informed consent (versioned), pre-test questionnaire (sections A–G, with non-blocking coherence warnings), 5-point eye-tracker calibration, task instructions with one example per block, optional practice with its own color palette, 10 s pupil baseline, experimental blocks, NASA-TLX, post-task sections J/K/L and a session report.
- **Live detection monitor (v1.1):** a separate read-only window for the researcher's screen shows a green/amber/red indicator of eye detection (LPV/RPV) over a 2 s moving window, ignoring blinks.
- **Five Stroop conditions:** Neutral (`XXXX`), Word, Reverse Stroop, Color and Stroop. Block order, trials per block (4–48), exposure time, inter-trial interval and instruction time are configurable.
- **Configurable experiment palette (v1.2):** the researcher chooses the four experimental colors from a catalog of ten (four more are reserved for practice). The server validates the choice (four distinct colors, none from the practice palette) and the panel warns about pairs that are hard to tell apart. The palette is stored with every session and exported (`colores_experimento`).
- **Unbiased rating scales (v1.2):** sections C, D, J and NASA-TLX use button scales with no preselected value, so an untouched item cannot be saved as a default score. The participant form also records color vision (`Daltonismo`).
- **Balanced trials:** congruent/neutral blocks assign N/4 trials to each color; incongruent blocks distribute trials evenly over the 12 non-matching word–ink pairs; option positions are randomized.
- **Eye tracking per trial:** every gaze, fixation, pupil and blink sample is stored with its session, trial and phase (`trial` / `baseline`). Pupil diameter in mm and px, BPOG/FPOG, camera-image data and blinks are kept raw.
- **Behavioral metrics:** reaction time (via `performance.now()`), accuracy, errors, omissions, anticipatory responses, per-block mean/median/SD/CV, and two clean interference contrasts: Stroop − Neutral and Reverse Stroop − Word (Color Test is reported separately), plus accuracy cost.
- **Mouse tracking (v1.1):** cursor start position, initiation and movement times, distance and full trajectory for every response (invisible to the participant).
- **Signal quality (v1.1):** gaze tracking validity (BPOG), fixation validity (FPOG), pupil detection (LPV/RPV), blinks and detection losses derived from the raw samples.
- **Administration panel:** researchers, sessions (detail report, exclusion), protocol configuration, visualizations, exports and audit log, protected with HMAC-signed session tokens.
- **Exports:** raw per-participant CSV (sample level), statistical CSV (trial level), complete CSV (participant level), session report, six ML-ready tables (subject context, block level, condition summary, quality control, blinks and mouse) and Excel/JSON.
- **Robust saving (v1.1):** eye-tracking capture starts at stimulus onset and every response is stored as soon as it happens, so interrupted sessions keep their data.
- **Mock mode:** `gazepoint-bridge --mock` streams a synthetic 60 Hz signal (flagged `simulated: true`) to develop and test without hardware.

![Session flow](docs/img/session-flow.png)

## Requirements

| Component | Version / notes |
|---|---|
| Node.js | ≥ 20 (with npm) |
| Browser | Firefox or a Chromium-based browser (tested with Firefox on Windows 10) |
| Eye tracker | Gazepoint GP3 / GP3 HD with **Gazepoint Control** running (optional if you use mock mode) |
| OS | Windows, macOS or Linux |

## Installation

```bash
git clone https://github.com/vgomezmex/GazeStroop.git
cd GazeStroop
npm install

# 1. Environment variables
cp .env.example .env          # then edit ADMIN_SESSION_SECRET

# 2. Create the SQLite database and seed the initial data
npm run setup
#    -> prints the administrator access code (random, shown once).
#       To choose it yourself: ADMIN_INITIAL_CODE=MY-CODE npm run setup

# Optional: create another administrator later
node scripts/create-admin.mjs MY-ADMIN-CODE "Lab administrator"

# Diagnose the installation (env, database, administrators)
npm run check
```

### Run

**For experimental sessions use the production build** (the development server compiles on demand and can introduce timing jitter):

```bash
npm run build
npm start                     # http://localhost:3000
```

For development only:

```bash
npm run dev
```

> When using `npm start` (standalone build), prefer an absolute path in `DATABASE_URL`, e.g. `file:/home/lab/GazeStroop/db/custom.db`.

## Connecting the Gazepoint GP3

The browser cannot open raw TCP sockets, so a small relay runs on the participant's computer:

```
GP3 (USB) → Gazepoint Control → TCP 127.0.0.1:4242 → gazepoint-bridge → WS 127.0.0.1:4243 → browser
```

1. Open **Gazepoint Control** and check that both eyes are detected.
2. Start the bridge and keep the terminal open during the session:
   ```bash
   cd gazepoint-bridge
   npm install
   npm start          # real device
   # npm run mock     # synthetic signal, no hardware needed
   ```
3. In **Admin panel → Configuration → Eye Tracker**, check the bridge URL (`ws://127.0.0.1:4243`), the physical screen width (cm) and the viewing distance (cm). The last two are used to convert the calibration error to degrees of visual angle and are stored with each session.
4. During calibration, click **"Abrir monitor de detección"** and drag the monitor window to the researcher's screen. If it turns red, ask the participant to reposition.

All OpenGaze attribute names are mapped in a single table (`FIELD_MAP` in `gazepoint-bridge/bridge.mjs`); see [`gazepoint-bridge/README.md`](gazepoint-bridge/README.md) for details and troubleshooting.

## Running a session

1. On the home screen, select the researcher and press **Iniciar Sesión** (a participant code is generated automatically if left empty).
2. The participant reads and accepts the consent, completes the pre-test form, and the researcher runs the **calibration** (success requires the 5 points validated by Gazepoint).
3. Instructions → practice (optional) → pupil baseline → experimental blocks → NASA-TLX → sections J, K and L.
4. The session report is shown at the end and remains available in **Admin panel → Sessions**.

Fill in the consent fields (study, researcher, institution, contact and ethics approval number) in **Admin panel → Configuration** before the first real session.

## Data export

| Format | Granularity |
|---|---|
| Raw CSV per participant | One row per eye-tracking sample (baseline and trials) with response and derived saccades |
| Statistical CSV | One row per trial with pre-test, block, session and post-test variables |
| Complete CSV | One row per participant |
| Session report CSV | One row per condition of a session |
| ML: subject context / block level / condition summary / QC | Analysis-ready tables, including gaze and pupil validity |
| Excel / JSON / CSV | Participants, sessions and trials |

Data model: `Participant → Session → Trial → EyeTrackingSample` (+ `CalibrationPoint`, `FeatureStore`, `ExperimentConfig`, `AuditLog`). See `prisma/schema.prisma`.

## Data protection

- Never commit `.env` or the database file (`db/*.db`): the database contains participant data. Both are excluded in `.gitignore`.
- Participants are identified by alphanumeric study codes. Aggregated exports omit personal data; the name and municipality of origin only appear in the "complete" CSV.
- Section G includes optional, potentially sensitive sociocultural items (e.g. indigenous self-identification); review them with your ethics committee.

## Project structure

```
gazepoint-bridge/     Node.js relay: OpenGaze TCP → WebSocket (real and --mock modes)
prisma/               Database schema (SQLite)
scripts/              setup, check-install, start-prod, build helper and create-admin
src/app/api/          REST endpoints (participant, trial, eye tracking, session, admin)
src/components/       Experiment screens and administration panel
src/app/monitor/      Live detection monitor (read-only window)
src/lib/              Shared metrics: interference, tracking quality, blinks, mouse
src/hooks/            useEyeTracker (WebSocket client, batching, calibration)
src/stores/           Session state machine (Zustand) and trial generation
src/types/            Conditions, colors and data types
```

## How to cite

If you use GazeStroop, please cite the software: https://doi.org/10.5281/zenodo.25268113 (see also [`CITATION.cff`](CITATION.cff)). The article describing the software is currently under review.

## License

[MIT](LICENSE) © 2026 Víctor Alberto Gómez-Pérez, Alejandro Jarillo-Silva, Armida González-Lorence, Sonia Mendoza, Omar Arturo Domínguez-Ramírez and Verónica Rodríguez-López.

## Contact

- Sonia Mendoza — sonia.mendoza@cinvestav.mx (Departamento de Computación, CINVESTAV-IPN)
- Alejandro Jarillo-Silva — ajarillo@unsis.edu.mx (Laboratorio de Interacción Humano-Computadora, Universidad de la Sierra Sur)

## Acknowledgements

Developed within the project *"Diseño y validación de un paradigma Stroop computarizado mediante eye tracking para evaluar interferencia y carga cognitiva"* at the Human-Computer Interaction Laboratory, Universidad de la Sierra Sur (Mexico).
