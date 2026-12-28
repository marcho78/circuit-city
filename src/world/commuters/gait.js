/**
 * Pure biomechanical walking gait, analytic 2-bone knee IK with planted feet,
 * natural pelvic obliquity, spinal counter-rotation, forefoot toe roll,
 * clavicle/shoulder articulation, expressive hands, and seated/standing poses.
 *
 * Character local frame:
 *   +Y up (sole on ground at y = 0)
 *   +Z forward (facing direction, heading = atan2(vx, vz))
 *   +X character's left side (+1 left, -1 right; viewer's right from front)
 */

const TAU = Math.PI * 2;
const PI = Math.PI;

export const GAIT_DIMS = {
  SOLE_OFFSET: 0.09,
  SHIN_LEN: 0.40,
  THIGH_LEN: 0.42,
  HIP_Y: 0.91,
  HIP_HALF_X: 0.094,
  SHOULDER_Y: 1.330,
  SHOULDER_HALF_X: 0.148,
  NECK_Y: 1.435,
  UPPER_ARM_LEN: 0.285,
  FOREARM_LEN: 0.245,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes foot local position (z forward, y lift above ground), foot pitch,
 * and forefoot toe roll for a normalized gait cycle u in [0, 1).
 *
 * Stance phase: u in [0, STANCE] -> foot stays planted on ground (yLift = 0)
 *   moving smoothly backward from +stepHalf to -stepHalf at exact ground speed.
 * Swing phase:  u in [STANCE, 1) -> foot lifts smoothly over a parabolic arc
 *   and swings forward from -stepHalf to +stepHalf.
 */
export function evaluateFootCycle(u, stepHalf, liftHeight, walkBlend) {
  const STANCE = 0.58;
  const phase = ((u % 1) + 1) % 1;

  let z = 0;
  let yLift = 0;
  let footPitch = 0; // positive = toe down (heel lifts), negative = toe up (heel strike)
  let toePitch = 0;  // counter-pitch on forefoot so toes remain flat on ground during push-off

  if (phase < STANCE) {
    const p = phase / STANCE; // 0..1 during ground contact
    z = stepHalf * (1 - 2 * p);
    yLift = 0;
    if (p < 0.14) {
      // Smooth heel-strike roll onto full sole
      const k = 1 - p / 0.14;
      footPitch = -0.17 * k * k;
      toePitch = 0.06 * k;
    } else if (p > 0.72) {
      // Natural heel-off / toe-off push phase (forefoot flexes against pavement)
      const toeT = (p - 0.72) / 0.28;
      const ease = toeT * toeT;
      footPitch = 0.30 * ease;
      toePitch = -0.26 * ease;
      yLift = 0.015 * ease;
    }
  } else {
    const s = (phase - STANCE) / (1 - STANCE); // 0..1 during aerial swing
    const ease = s * s * (3 - 2 * s);
    z = stepHalf * (-1 + 2 * ease);
    const arc = Math.sin(s * PI);
    yLift = liftHeight * Math.pow(arc, 1.12);
    // Natural plantarflexion at toe-off transitioning to gentle dorsiflexion before heel strike
    footPitch = 0.24 * Math.pow(1 - s, 1.3) - 0.16 * Math.pow(s, 1.7);
    toePitch = -0.10 * Math.pow(1 - s, 1.4) + 0.06 * Math.pow(s, 1.5);
  }

  return {
    z: z * walkBlend,
    yLift: yLift * walkBlend,
    footPitch: footPitch * walkBlend,
    toePitch: toePitch * walkBlend,
    planted: phase < STANCE * 0.84 || walkBlend < 0.05,
  };
}

/**
 * Analytic 2-bone knee IK in the sagittal (Y, Z) plane.
 * Guarantees knee always bends naturally forward (+Z) and thigh/shin lengths stay exact.
 */
export function solveLegIK(hip, ankle, L1 = GAIT_DIMS.THIGH_LEN, L2 = GAIT_DIMS.SHIN_LEN) {
  const dy = ankle.y - hip.y;
  const dz = ankle.z - hip.z;
  const rawDist = Math.hypot(dy, dz);
  const maxReach = L1 + L2 - 0.004;
  const minReach = Math.abs(L1 - L2) + 0.04;
  const dist = clamp(rawDist, minReach, maxReach);

  // Direction from hip to ankle relative to straight down (0, -1)
  const basePitch = Math.atan2(dz, Math.max(0.05, -dy));
  const cosAlpha = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const alpha = Math.acos(cosAlpha);

  // Knee bends forward (+Z), so thigh pitches forward by +alpha from H->A chord
  const thighPitch = basePitch + alpha;

  const knee = {
    x: hip.x + (ankle.x - hip.x) * (L1 / (L1 + L2)),
    y: hip.y - L1 * Math.cos(thighPitch),
    z: hip.z + L1 * Math.sin(thighPitch),
  };

  // Exact shin pitch from knee to actual ankle target
  const shinPitch = Math.atan2(ankle.z - knee.z, Math.max(0.04, -(ankle.y - knee.y)));

  // In Three.js right-handed coordinates, rotating a -Y limb by rx = -pitch swings it toward +Z
  return {
    knee,
    thighPitch,
    shinPitch,
    thighRx: -thighPitch,
    shinRx: -shinPitch,
  };
}

/**
 * Computes complete articulated pose for one commuter at absolute time `t`.
 * Preserves the exact public pose contract required by commuters.js & portraits.js.
 */
export function computeCommuterPose({
  speed = 0,
  arcDist = 0,
  time = 0,
  phaseOffset = 0,
  heightScale = 1,
  lookYaw = 0,
  lookPitch = 0,
  idleStyle = 'stand',
  carriesSatchel = false,
  carriesBriefcase = undefined,
  leftGroundDelta = 0,
  rightGroundDelta = 0,
  seatHeight = 0.612,
  recline = 0,
  legRoom = 0,
  footShiftX = 0,
} = {}) {
  const isSeated = idleStyle === 'seated' && speed < 0.08;
  const holdBriefcase = carriesBriefcase !== undefined ? carriesBriefcase : carriesSatchel;
  const walkBlend = isSeated ? 0 : smoothstep(0.06, 0.42, speed);
  const speedNorm = clamp(speed / 2.0, 0, 1.25);

  // Per-commuter natural cadence & contrapposto handedness
  const stanceSign = phaseOffset > 0.5 ? 1 : -1;
  const strideCycle = (1.18 + 0.56 * clamp(speedNorm, 0, 1.1)) * heightScale;
  const stepHalf = clamp((strideCycle * 0.255) / heightScale, 0.14, 0.42);
  const liftHeight = 0.062 + 0.036 * speedNorm;

  // Deterministic arc-tied phase -> planted feet never slide
  const phi = (((arcDist / Math.max(0.4, strideCycle)) + phaseOffset) % 1 + 1) % 1;
  const tauPhi = phi * TAU;

  const idleFactor = 1 - walkBlend;
  const breathPhase = time * 1.38 + phaseOffset * TAU;
  const breath = Math.sin(breathPhase) * 0.0055;
  const idleSway = (isSeated ? 0.008 : 0.024) * Math.sin(time * 0.56 + phaseOffset * 11.3) * idleFactor;

  // Walking pelvis bounce, lateral shift, and pelvic obliquity (drop toward swing leg)
  const walkBob = (-0.022 * Math.cos(tauPhi * 2) - 0.011) * walkBlend * (0.65 + 0.35 * speedNorm);
  const walkSway = Math.sin(tauPhi) * 0.028 * walkBlend;
  const idleHipShift = (isSeated ? 0 : 0.020 * stanceSign) * idleFactor;

  const pelvisX = walkSway + idleSway + idleHipShift;
  // Adaptive seated pelvis height: seat top + soft seated thigh thickness (~0.088m)
  const seatedPelvisY = seatHeight / Math.max(0.82, heightScale) + 0.088;
  const pelvisY = isSeated ? seatedPelvisY : GAIT_DIMS.HIP_Y + walkBob;

  // Authentic pelvic obliquity (roll) + pelvic yaw + counter-rotating spine/chest
  const pelvisRoll = (-Math.sin(tauPhi) * 0.048 * walkBlend) + (isSeated ? 0 : 0.030 * stanceSign * idleFactor);
  const pelvisYaw = Math.sin(tauPhi) * 0.092 * walkBlend + (isSeated ? 0 : -0.045 * stanceSign * idleFactor);

  // Spine & thoracic counter-twist + relaxed posture lean
  const converseTurn = idleStyle === 'converse' ? Math.sin(time * 0.48 + phaseOffset * 7.1) * 0.06 * idleFactor : 0;
  const torsoTwistYaw = -Math.sin(tauPhi) * 0.125 * walkBlend + converseTurn;
  const baseLean = isSeated
    ? (holdBriefcase ? 0.04 : -0.055) - recline + Math.sin(time * 0.35 + phaseOffset * 5.2) * 0.018
    : (0.026 + 0.056 * speedNorm) * walkBlend +
      (idleStyle === 'phone' ? 0.048 * idleFactor : 0.012 * idleFactor);
  const torsoLeanPitch = baseLean;
  const satchelBalanceRoll = holdBriefcase ? -0.020 : 0;
  const torsoSideRoll = -Math.sin(tauPhi) * 0.036 * walkBlend - idleSway * 0.55 - pelvisRoll * 0.55 + satchelBalanceRoll;

  // Evaluate feet
  let leftFoot;
  let rightFoot;
  let leftAnkle;
  let rightAnkle;

  const leftHip = {
    x: pelvisX + GAIT_DIMS.HIP_HALF_X * Math.cos(pelvisYaw),
    y: pelvisY + Math.sin(pelvisRoll) * GAIT_DIMS.HIP_HALF_X,
    z: -GAIT_DIMS.HIP_HALF_X * Math.sin(pelvisYaw),
  };
  const rightHip = {
    x: pelvisX - GAIT_DIMS.HIP_HALF_X * Math.cos(pelvisYaw),
    y: pelvisY - Math.sin(pelvisRoll) * GAIT_DIMS.HIP_HALF_X,
    z: GAIT_DIMS.HIP_HALF_X * Math.sin(pelvisYaw),
  };

  if (isSeated) {
    // Relaxed seated leg placement adapting naturally to both 0.485 m platform benches & 0.612 m street benches
    // Keep footPitch = 0 so shoe soles sit dead-flat on floor with zero toe dip below y = 0!
    const lowSeatBoost = clamp((0.58 - seatHeight) * 0.45, 0, 0.08) + legRoom;
    const shiftYaw = clamp(footShiftX * 0.9, -0.35, 0.35);
    leftFoot = { z: 0.44 + lowSeatBoost, yLift: 0, footPitch: 0, toePitch: 0, planted: true, yawOffset: 0.14 + shiftYaw };
    rightFoot = { z: 0.30 + lowSeatBoost, yLift: 0, footPitch: 0, toePitch: 0, planted: true, yawOffset: -0.10 + shiftYaw };
    leftAnkle = {
      x: GAIT_DIMS.HIP_HALF_X + 0.032 + footShiftX,
      y: GAIT_DIMS.SOLE_OFFSET + leftGroundDelta / heightScale,
      z: leftFoot.z,
    };
    rightAnkle = {
      x: -(GAIT_DIMS.HIP_HALF_X + 0.024) + footShiftX,
      y: GAIT_DIMS.SOLE_OFFSET + rightGroundDelta / heightScale,
      z: rightFoot.z,
    };
  } else {
    leftFoot = evaluateFootCycle(phi, stepHalf, liftHeight, walkBlend);
    rightFoot = evaluateFootCycle(phi + 0.5, stepHalf, liftHeight, walkBlend);

    // Relaxed contrapposto standing stance (unloaded foot slightly ahead & naturally turned out)
    const idleStagger = 0.072 * idleFactor * stanceSign;
    const stanceWidth = GAIT_DIMS.HIP_HALF_X + 0.010 * idleFactor;
    leftFoot.yawOffset = (0.14 + 0.05 * Math.max(0, -stanceSign)) * idleFactor + 0.045 * walkBlend;
    rightFoot.yawOffset = -(0.12 + 0.05 * Math.max(0, stanceSign)) * idleFactor - 0.045 * walkBlend;

    leftAnkle = {
      x: stanceWidth + 0.008 * Math.max(0, -stanceSign) * idleFactor,
      y: GAIT_DIMS.SOLE_OFFSET + leftFoot.yLift + leftGroundDelta / heightScale,
      z: leftFoot.z - idleStagger * 0.55 + 0.022 * idleFactor,
    };
    rightAnkle = {
      x: -(stanceWidth + 0.008 * Math.max(0, stanceSign) * idleFactor),
      y: GAIT_DIMS.SOLE_OFFSET + rightFoot.yLift + rightGroundDelta / heightScale,
      z: rightFoot.z + idleStagger * 0.55 - 0.018 * idleFactor,
    };
  }

  const leftLeg = solveLegIK(leftHip, leftAnkle);
  const rightLeg = solveLegIK(rightHip, rightAnkle);
  if (isSeated && footShiftX) {
    const yawShift = clamp(Math.atan2(footShiftX, 0.36), -0.68, 0.68);
    leftLeg.thighYaw = yawShift;
    rightLeg.thighYaw = yawShift;
  }

  // Upper torso / shoulder & neck coordinates (preserves GAIT_DIMS.NECK_Y = 1.435 standing)
  const torsoH = GAIT_DIMS.SHOULDER_Y - GAIT_DIMS.HIP_Y;
  const totalUpperYaw = pelvisYaw + torsoTwistYaw;
  const shoulderCenterY = pelvisY + torsoH * Math.cos(torsoLeanPitch) + breath;
  const shoulderCenterZ = torsoH * Math.sin(torsoLeanPitch);

  const neckH = GAIT_DIMS.NECK_Y - GAIT_DIMS.HIP_Y;
  const neckPos = {
    x: pelvisX - Math.sin(torsoSideRoll) * neckH,
    y: pelvisY + neckH * Math.cos(torsoLeanPitch) + breath,
    z: neckH * Math.sin(torsoLeanPitch),
  };

  // Opposite arm swing: left arm swings forward (+pitch) when right leg steps forward
  const armAmp = (0.30 + 0.25 * speedNorm) * walkBlend;
  const leftArmSwing = -Math.cos(tauPhi) * armAmp;
  const rightArmSwing = Math.cos(tauPhi) * armAmp * (holdBriefcase ? 0.34 : 1.0);

  // Expressive head glance (retains portrait interface; gazes cleanly down onto chest-level phone!)
  const readingPhone = (idleStyle === 'phone' || (isSeated && phaseOffset < 0.55)) && !holdBriefcase && idleFactor > 0.55;
  const ambientYaw = Math.sin(time * 0.42 + phaseOffset * 17.1) * (idleStyle === 'converse' ? 0.08 : readingPhone ? 0.04 : 0.14) * idleFactor;
  const phoneLookYaw = readingPhone ? -0.14 * idleFactor : 0;
  const headYaw = clamp(lookYaw + ambientYaw + phoneLookYaw - totalUpperYaw * 0.45, -0.78, 0.78);
  const headPitch = clamp(
    lookPitch +
      (readingPhone ? (isSeated ? 0.44 : 0.48) * idleFactor : 0) +
      Math.sin(time * 0.36 + phaseOffset * 9) * (idleStyle === 'converse' ? 0.06 : 0.03) * idleFactor,
    -0.36,
    0.58,
  );
  const headRoll = (idleStyle === 'converse'
    ? Math.sin(time * 0.52 + phaseOffset * 12) * 0.055
    : readingPhone
      ? -0.045
      : Math.sin(time * 0.28 + phaseOffset * 7) * 0.025) * idleFactor;

  // Arm & hand kinematics (side: +1 left, -1 right)
  function solveArm(side, swingPitch, holdingPhone) {
    const isLoadedSide = side === -1 && holdBriefcase;
    const clavicleLift =
      (isLoadedSide ? -0.015 : 0.004 * Math.sin(breathPhase)) +
      swingPitch * 0.016 * walkBlend;
    const clavicleProtract = swingPitch * 0.024 * walkBlend;

    const sx =
      pelvisX -
      Math.sin(torsoSideRoll) * torsoH +
      side * GAIT_DIMS.SHOULDER_HALF_X * Math.cos(totalUpperYaw);
    const sy = shoulderCenterY + clavicleLift;
    const sz =
      shoulderCenterZ +
      0.004 -
      side * GAIT_DIMS.SHOULDER_HALF_X * Math.sin(totalUpperYaw) +
      clavicleProtract;

    let upperPitch = swingPitch;
    let elbowBend = 0.22 + Math.max(0, swingPitch) * 0.46 + 0.11 * walkBlend;
    let abductRz = side * (0.046 + 0.024 * walkBlend);
    let upperYaw = -side * 0.06;
    let forearmPronation = side * 0.20; // palms relaxed slightly inward toward body
    let wristPitch = -0.04 * Math.cos(tauPhi) * side * walkBlend;
    let wristYaw = 0;
    let fingerCurl = 0.30;
    let thumbPose = 'relaxed';

    if (isLoadedSide) {
      // Firm briefcase grip: abduct arm cleanly past flared coat hems so curled fingers & handle stay 100% visible
      upperPitch = swingPitch * 0.72 + 0.04;
      elbowBend = 0.14 + 0.08 * walkBlend;
      abductRz = side * (0.145 + 0.015 * walkBlend);
      forearmPronation = side * 0.05;
      fingerCurl = 0.92;
      thumbPose = 'grip';
    } else if (side === -1 && carriesSatchel && !holdBriefcase) {
      // Crossbody messenger bag rests on rear-right hip: clear right arm smoothly forward & slightly outward
      upperPitch = (swingPitch < 0 ? swingPitch * 0.45 : swingPitch * 0.88) + 0.08 * walkBlend;
      elbowBend = 0.28 + Math.max(0, swingPitch) * 0.42 + 0.10 * walkBlend;
      abductRz = side * (0.082 + 0.024 * walkBlend);
      upperYaw = -side * 0.08;
      forearmPronation = side * 0.22;
      fingerCurl = 0.34;
    } else if (holdingPhone) {
      // Natural smartphone reading posture: phone lifted up to mid/upper chest height, eyes directed straight at it!
      upperPitch = (isSeated ? 0.34 : 0.36) * idleFactor + swingPitch * walkBlend;
      elbowBend = (isSeated ? 1.38 : 1.62) * idleFactor + elbowBend * walkBlend;
      abductRz = side * (0.04 * walkBlend + 0.03 * idleFactor);
      upperYaw = -side * (isSeated ? 0.34 : 0.38) * idleFactor;
      forearmPronation = side * 0.98 * idleFactor;
      wristPitch = -0.18 * idleFactor;
      fingerCurl = 0.46;
      thumbPose = 'phone';
    } else if (isSeated) {
      // Relaxed seated free arm resting palm-down comfortably on thigh
      upperPitch = 0.28 + (side === 1 ? 0.02 : -0.02);
      elbowBend = 0.68 + Math.sin(time * 0.4 + phaseOffset * 6 + side) * 0.03;
      abductRz = side * -0.02;
      upperYaw = -side * 0.16;
      forearmPronation = -side * 0.72;
      wristPitch = -0.06;
      fingerCurl = 0.32;
    } else if (idleStyle === 'converse' && idleFactor > 0.3) {
      // Organic conversational gesture on primary hand, relaxed poised arm on opposite side
      const gestureWave = 0.5 + 0.5 * Math.sin(time * 1.25 + phaseOffset * 13.7);
      const isGestureHand = (side === 1 && stanceSign > 0) || (side === -1 && stanceSign <= 0);
      if (isGestureHand) {
        upperPitch = (0.14 + 0.10 * gestureWave) * idleFactor + swingPitch * walkBlend;
        elbowBend = (0.86 + 0.24 * gestureWave) * idleFactor + elbowBend * walkBlend;
        abductRz = side * (0.055 * idleFactor + 0.04 * walkBlend);
        upperYaw = -side * 0.16 * idleFactor;
        forearmPronation = side * (0.45 + 0.20 * gestureWave) * idleFactor;
        wristPitch = (0.08 * Math.sin(time * 2.1 + phaseOffset * 9)) * idleFactor;
        fingerCurl = 0.22;
        thumbPose = 'gesture';
      } else {
        upperPitch = 0.06 * idleFactor + swingPitch * walkBlend;
        elbowBend = 0.32 * idleFactor + elbowBend * walkBlend;
        abductRz = side * (0.036 * idleFactor + 0.04 * walkBlend);
      }
    } else if (idleFactor > 0.2) {
      // Relaxed standing contrapposto arms (slight natural elbow curve, never soldier-stiff)
      const isWatchArm = side === 1 && idleStyle === 'board';
      const watchPeek = isWatchArm ? smoothstep(0.55, 0.92, Math.sin(time * 0.28 + phaseOffset * 8.3)) : 0;
      upperPitch = (0.05 + 0.18 * watchPeek) * idleFactor + swingPitch * walkBlend;
      elbowBend = (0.22 + (side === stanceSign ? 0.08 : 0.0) + 0.92 * watchPeek) * idleFactor + elbowBend * walkBlend;
      abductRz = side * (0.042 - 0.10 * watchPeek) * idleFactor + abductRz * walkBlend;
      forearmPronation = side * (0.20 + 0.45 * watchPeek) * idleFactor + forearmPronation * walkBlend;
    }

    const uLen = GAIT_DIMS.UPPER_ARM_LEN;
    const fLen = GAIT_DIMS.FOREARM_LEN;

    const elbow = {
      x: sx + Math.sin(abductRz) * uLen,
      y: sy - uLen * Math.cos(upperPitch) * Math.cos(abductRz),
      z: sz + uLen * Math.sin(upperPitch),
    };

    const forearmPitch = upperPitch + elbowBend;
    const wrist = {
      x: elbow.x + Math.sin(abductRz * 0.45 + upperYaw * 0.35) * fLen,
      y: elbow.y - fLen * Math.cos(forearmPitch),
      z: elbow.z + fLen * Math.sin(forearmPitch),
    };

    return {
      shoulder: { x: sx, y: sy, z: sz },
      elbow,
      wrist,
      upperPitch,
      forearmPitch,
      upperRx: -upperPitch,
      forearmRx: -forearmPitch,
      abductRz,
      upperYaw,
      clavicleLift,
      clavicleProtract,
      forearmPronation,
      wristPitch,
      wristYaw,
      fingerCurl,
      thumbPose,
    };
  }

  const leftArm = solveArm(+1, leftArmSwing, false);
  const rightArm = solveArm(-1, rightArmSwing, readingPhone);

  return {
    phi,
    walkBlend,
    isSeated,
    pelvis: { x: pelvisX, y: pelvisY, z: 0, yaw: pelvisYaw, roll: pelvisRoll },
    spine: {
      yaw: torsoTwistYaw * 0.48,
      rx: torsoLeanPitch * 0.52,
      rz: torsoSideRoll * 0.52,
      breath,
    },
    torso: {
      x: pelvisX,
      y: pelvisY,
      z: 0,
      yaw: totalUpperYaw,
      rx: torsoLeanPitch,
      rz: torsoSideRoll,
    },
    neck: neckPos,
    head: { yaw: totalUpperYaw + headYaw, rx: headPitch, rz: headRoll },
    leftHip,
    rightHip,
    leftAnkle,
    rightAnkle,
    leftLeg,
    rightLeg,
    leftFoot: { ...leftFoot },
    rightFoot: { ...rightFoot },
    leftArm,
    rightArm,
    holdingPhone: readingPhone,
  };
}

/**
 * Analytic 2-bone arm IK for gripping a vertical tram brass handrail pole.
 * Solves upper-arm yaw, pitch, and elbow flexion in rider-local bind coordinates
 * so the palm center reaches `targetLocal` cleanly with a natural downward elbow drop.
 */
export function solveArmPoleGrip(arm, side, shoulderLocal, targetLocal) {
  const L1 = GAIT_DIMS.UPPER_ARM_LEN;
  // Palm center sits ~0.036 m past wrist along forearm -Y axis so curled fingers wrap the pole
  const L2 = GAIT_DIMS.FOREARM_LEN + 0.036;

  const dx = targetLocal.x - shoulderLocal.x;
  const dy = targetLocal.y - shoulderLocal.y;
  const dz = targetLocal.z - shoulderLocal.z;
  const horiz = Math.max(0.04, Math.hypot(dx, dz));
  const rawDist = Math.hypot(dx, dy, dz);
  const dist = clamp(rawDist, Math.abs(L1 - L2) + 0.05, L1 + L2 - 0.008);

  // Rotate sagittal arm plane around Y to point straight at the vertical pole
  const yaw = Math.atan2(dx, Math.max(0.02, dz));
  // Base pitch of shoulder->hand vector measured forward (+Z) from straight down (-Y)
  const basePitch = Math.atan2(horiz, -dy);
  // Law of cosines for natural elbow-down bend
  const cosAlpha = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const cosBeta = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
  const elbowBend = PI - Math.acos(cosBeta);

  const upperPitch = basePitch - alpha;
  const forearmPitch = upperPitch + elbowBend;

  arm.upperPitch = upperPitch;
  arm.forearmPitch = forearmPitch;
  arm.upperRx = -upperPitch;
  arm.forearmRx = -forearmPitch;
  arm.upperYaw = yaw;
  arm.abductRz = side * 0.03;
  arm.forearmPronation = side * 0.14;
  arm.wristPitch = 0.06;
  arm.wristYaw = 0;
  arm.fingerCurl = 0.94;
  arm.thumbPose = 'grip';
}
