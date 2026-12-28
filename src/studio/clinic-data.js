/**
 * Simulated Crash Clinic diagnostic incidents inspired by Omarchy's
 * coredumpctl crash diagnosis workflow. Clearly labelled as local simulation.
 */

export const CLINIC_INCIDENTS = [
  {
    id: 'tram-sig',
    code: 'INC-01',
    shortTitle: 'TRAM-SIG',
    service: 'tram-dispatchd.service',
    board: 'OMARCHY CENTRAL · XPS-15',
    signal: 'SIGSEGV (11)',
    severity: 'CRITICAL',
    summary:
      'Amber Line 01 platform sign froze 4 seconds before train arrival. Daemon dumped core while formatting the upcoming route table.',
    frames: [
      {
        id: 'f0',
        addr: '#0  0x000055a2e4019b10',
        fn: 'format_departure_row (timetable.c:142)',
        clue: 'Dereferenced slot->dest_label without checking NULL after an empty express skip slot.',
        suspicious: true,
      },
      {
        id: 'f1',
        addr: '#1  0x000055a2e401a084',
        fn: 'render_platform_board (board.c:89)',
        clue: 'Iterated all 4 departure rows including a newly skipped express slot returned by clock sync.',
        suspicious: false,
      },
      {
        id: 'f2',
        addr: '#2  0x000055a2e401471c',
        fn: 'dispatch_tick (main.c:214)',
        clue: 'Fired normally on the 1000ms monotonic timer.',
        suspicious: false,
      },
      {
        id: 'f3',
        addr: '#3  0x00007f9e1c42a10f',
        fn: '__libc_start_main (libc.so.6)',
        clue: 'Standard process entry frame.',
        suspicious: false,
      },
    ],
    journal: [
      '18:41:09 omarchy tram-dispatchd[4182]: sync ok: Line 01 -> Windows in 12s',
      '18:41:10 omarchy tram-dispatchd[4182]: bridge notice: Express slot 03 cleared (dest_label=NULL)',
      '18:41:10 omarchy kernel: tram-dispatchd[4182]: segfault at 0x0000000000000000 ip 000055a2e4019b10',
      '18:41:10 omarchy systemd-coredump[4219]: Process 4182 (tram-dispatchd) dumped core.',
    ],
    telemetry: [
      { label: 'FAULT ADDR', value: '0x00000000', state: 'alert' },
      { label: 'CLOCK DRIFT', value: '0.2 ms', state: 'ok' },
      { label: 'BUS CRC', value: '0 ERR', state: 'ok' },
      { label: 'SLOT COUNT', value: '3 / 4', state: 'warn' },
    ],
    hypotheses: [
      {
        id: 'clock-drift',
        title: 'Monotonic timer skew overflowed the countdown buffer',
        correct: false,
        feedback: 'Ruled out: telemetry shows 0.2 ms clock drift and dispatch_tick completed normally before frame #0.',
      },
      {
        id: 'null-dest',
        title: 'Null pointer dereference on cleared express slot dest_label',
        correct: true,
        feedback: 'Exact match: fault address 0x0 in format_departure_row right after Express slot 03 cleared dest_label=NULL.',
      },
      {
        id: 'bus-crc',
        title: 'Corrupted copper trace CRC frame from HP Windows bridge',
        correct: false,
        feedback: 'Ruled out: BUS CRC reports 0 errors; the fault happened locally during string formatting.',
      },
    ],
    patchFile: 'src/dispatch/timetable.c',
    diff: [
      { type: 'ctx', text: '@@ -139,7 +139,10 @@ int format_departure_row(char *out, size_t n, const Slot *slot) {' },
      { type: 'ctx', text: '   if (!slot || !out || n == 0) return -EINVAL;' },
      { type: 'del', text: '-  return snprintf(out, n, "L%s %-14s %3ds", slot->line, slot->dest_label, slot->eta);' },
      { type: 'add', text: '+  const char *label = slot->dest_label ? slot->dest_label : "EXPRESS CLEAR";' },
      { type: 'add', text: '+  if (slot->cleared) return snprintf(out, n, "L%s %-14s  --", slot->line, label);' },
      { type: 'add', text: '+  return snprintf(out, n, "L%s %-14s %3ds", slot->line, label, slot->eta);' },
      { type: 'ctx', text: ' }' },
    ],
    verifications: [
      'Unit replay with cleared slot (dest_label=NULL) exits 0 without fault',
      'Amber Line 01 platform sign remains synchronized with tram clock',
      'Core dump cleared and watchdog restart count reset',
    ],
  },
  {
    id: 'fan-pwm',
    code: 'INC-02',
    shortTitle: 'FAN-PWM',
    service: 'omarchy-fan-governor.service',
    board: 'XPS-15 BLOWER DECK',
    signal: 'SIGABRT (6)',
    severity: 'HIGH',
    summary:
      'Overhead shadow fan stalled after an assertion abort when the ambient work-lamp sensor dipped below its LUT floor.',
    frames: [
      {
        id: 'f0',
        addr: '#0  0x00007f11a9114e5c',
        fn: '__pthread_kill_implementation (libc.so.6)',
        clue: 'Raised by assert() failure inside the PWM duty curve interpolator.',
        suspicious: false,
      },
      {
        id: 'f1',
        addr: '#1  0x000055c188204390',
        fn: 'interpolate_pwm_curve (pwm_lut.c:76)',
        clue: 'assert(temp_c >= lut[0].temp_c) aborted when sensor returned 18.4 C below 20.0 C table start.',
        suspicious: true,
      },
      {
        id: 'f2',
        addr: '#2  0x000055c188202c18',
        fn: 'apply_thermal_step (governor.c:164)',
        clue: 'Passed valid filtered thermal reading 18.4 C into curve lookup.',
        suspicious: false,
      },
    ],
    journal: [
      '18:44:01 omarchy fan-governor[1904]: dusk drop detected: board ambient 18.4 C',
      '18:44:01 omarchy fan-governor[1904]: pwm_lut.c:76: Assertion `temp_c >= lut[0].temp_c` failed.',
      '18:44:01 omarchy systemd[1]: omarchy-fan-governor.service: Main process exited, status=6/ABRT',
    ],
    telemetry: [
      { label: 'BOARD TEMP', value: '18.4 C', state: 'warn' },
      { label: 'LUT FLOOR', value: '20.0 C', state: 'alert' },
      { label: 'PWM DUTY', value: '0 %', state: 'alert' },
      { label: 'FAN TACH', value: 'STALLED', state: 'warn' },
    ],
    hypotheses: [
      {
        id: 'lut-clamp',
        title: 'Unclamped thermal LUT assertion aborted on cool 18.4 C reading',
        correct: true,
        feedback: 'Exact match: interpolate_pwm_curve asserted temp_c >= 20.0 C instead of clamping to minimum safe duty.',
      },
      {
        id: 'bearing-jam',
        title: 'Physical fan motor seized and tripped over-current protection',
        correct: false,
        feedback: 'Ruled out: journal records a software SIGABRT assertion failure before PWM was written.',
      },
      {
        id: 'bad-sensor',
        title: 'I2C thermal bus returned NaN / disconnected sentinel',
        correct: false,
        feedback: 'Ruled out: sensor returned a clean, plausible evening reading of 18.4 C.',
      },
    ],
    patchFile: 'src/thermal/pwm_lut.c',
    diff: [
      { type: 'ctx', text: '@@ -73,6 +73,7 @@ uint8_t interpolate_pwm_curve(float temp_c, const Point *lut, size_t len) {' },
      { type: 'del', text: '-  assert(temp_c >= lut[0].temp_c);' },
      { type: 'add', text: '+  if (temp_c <= lut[0].temp_c) return lut[0].duty_pct;' },
      { type: 'add', text: '+  if (temp_c >= lut[len - 1].temp_c) return lut[len - 1].duty_pct;' },
      { type: 'ctx', text: '   return linear_sample(temp_c, lut, len);' },
      { type: 'ctx', text: ' }' },
    ],
    verifications: [
      'Boundary test at 10.0 C and 18.4 C returns safe idle duty (24%)',
      'Overhead case fan resumes smooth 620 RPM shadow sweep',
      'Thermal governor passes fuzz sweep from -5 C to 105 C',
    ],
  },
  {
    id: 'dgx-link',
    code: 'INC-03',
    shortTitle: 'DGX-LINK',
    service: 'bridge-muxd.service',
    board: 'DGX H100 INTERCONNECT',
    signal: 'EPROTO (71)',
    severity: 'MEDIUM',
    summary:
      'Bridge signal telemetry between Omarchy Central and the DGX compute skyline dropped frames after a jumbo header length mismatch.',
    frames: [
      {
        id: 'f0',
        addr: '#0  0x00005610f0441a22',
        fn: 'parse_bridge_header (mux_frame.c:118)',
        clue: 'Read 16-bit big-endian payload length as host little-endian (0x0040 -> 16384 bytes), exceeding 4096 MTU.',
        suspicious: true,
      },
      {
        id: 'f1',
        addr: '#1  0x00005610f0442210',
        fn: 'route_telemetry_packet (bridge.c:205)',
        clue: 'Rejected packet with -EPROTO and closed the telemetry lane.',
        suspicious: false,
      },
    ],
    journal: [
      '18:47:15 omarchy bridge-muxd[5109]: rx frame hdr=0x0040 decoded_len=16384 mtu=4096',
      '18:47:15 omarchy bridge-muxd[5109]: lane DGX-01 dropped: EPROTO (payload exceeds MTU)',
      '18:47:16 omarchy bridge-muxd[5109]: fallback visual pulse active (simulated telemetry only)',
    ],
    telemetry: [
      { label: 'WIRE LEN', value: '0x0040 (64B)', state: 'ok' },
      { label: 'DECODED', value: '16384 B', state: 'alert' },
      { label: 'LANE MTU', value: '4096 B', state: 'ok' },
      { label: 'DROP RATE', value: '100 %', state: 'alert' },
    ],
    hypotheses: [
      {
        id: 'cable-noise',
        title: 'Physical ribbon bridge interference corrupted payload bytes',
        correct: false,
        feedback: 'Ruled out: wire header is cleanly 0x0040 (64 bytes); 0x4000 (16384) is an exact byte swap.',
      },
      {
        id: 'endian-swap',
        title: 'Missing ntohs() byte-order conversion on network header length',
        correct: true,
        feedback: 'Exact match: big-endian 0x0040 (64 B) read as little-endian becomes 0x4000 (16384 B), blowing past the 4096 B MTU.',
      },
      {
        id: 'mtu-small',
        title: 'Bridge MTU needs raising to 32 KB for telemetry packets',
        correct: false,
        feedback: 'Ruled out: the true telemetry frame is only 64 bytes; raising MTU would mask a framing bug.',
      },
    ],
    patchFile: 'src/bridge/mux_frame.c',
    diff: [
      { type: 'ctx', text: '@@ -115,7 +115,7 @@ int parse_bridge_header(const uint8_t *buf, FrameHdr *hdr) {' },
      { type: 'ctx', text: '   hdr->lane_id = buf[0];' },
      { type: 'del', text: '-  hdr->payload_len = *(const uint16_t *)(buf + 2);' },
      { type: 'add', text: '+  hdr->payload_len = ((uint16_t)buf[2] << 8) | (uint16_t)buf[3];' },
      { type: 'ctx', text: '   if (hdr->payload_len > BRIDGE_MTU) return -EPROTO;' },
    ],
    verifications: [
      'Wire header 0x0040 decodes cleanly to 64 bytes on x86_64 and ARM64',
      'DGX-01 bridge telemetry lane reconnects with 0% drop rate',
      'Strict bounds check preserves 4096 B MTU safety cap',
    ],
  },
];

export function evaluateClinicHypothesis(incidentId, hypothesisId) {
  const incident = CLINIC_INCIDENTS.find((item) => item.id === incidentId);
  if (!incident) return { ok: false, correct: false, feedback: 'Unknown incident.' };
  const choice = incident.hypotheses.find((h) => h.id === hypothesisId);
  if (!choice) return { ok: false, correct: false, feedback: 'Select a hypothesis to check.' };
  return {
    ok: true,
    correct: Boolean(choice.correct),
    feedback: choice.feedback,
    incident,
  };
}

export function buildClinicBugReportMarkdown(incident) {
  return `# [${incident.code}] ${incident.service} — ${incident.signal}

> Simulated Crash Clinic report from Circuit City Omarchy Studio.

- **Board:** ${incident.board}
- **Signal:** ${incident.signal}
- **Summary:** ${incident.summary}

## Verified Patch (\`${incident.patchFile}\`)

\`\`\`diff
${incident.diff.map((line) => line.text).join('\n')}
\`\`\`

## Verification Checks

${incident.verifications.map((item) => `- [x] ${item}`).join('\n')}
`;
}
