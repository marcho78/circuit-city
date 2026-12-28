/**
 * Circuit City — Third-Person Urban Courier Locomotion & Biomechanics
 *
 * Pure JS (no DOM/WebGL dependencies) so full idle / walk (2.2 m/s) / jog (3.6 m/s) /
 * sprint (6.6 m/s) / slope / turn-banking / reduced-motion kinematics can be tested
 * deterministically under Node.
 *
 * Character local frame:
 *   +Y up (shoe soles grounded on y = 0)
 *   +Z forward (world heading = root.rotation.y = yaw)
 *   +X character's left (+1 left, -1 right)
 */

import { GAIT_DIMS, solveLegIK } from '../commuters/gait.js';

const PI = Math.PI;
const TAU = PI * 2;

export const AVATAR_SPEEDS = {
  WALK: 2.2,
  JOG: 3.6,
  SPRINT: 6.6,
};

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function wrapAngle(a) {
  return (((a + PI) % TAU) + TAU) % TAU - PI;
}

/**
 * Computes realistic full two-footfall stride length (metres) for a given ground speed.
 *   - Walk 2.2 m/s   -> ~1.54 m (1.43 strides/s = 2.86 steps/s)
 *   - Jog  3.6 m/s   -> ~2.18 m (1.65 strides/s = 3.30 steps/s)
 *   - Sprint 6.6 m/s -> ~3.28 m (2.01 strides/s = 4.02 steps/s)
 */
export function strideLengthForSpeed(speed, heightScale = 1.0) {
  const s = clamp(speed, 0, 8.5);
  const walkToJog = smooth(2.0, 3.8, s);
  const jogToSprint = smooth(3.5, 6.6, s);
  const base = mix(mix(1.36 + 0.08 * s, 2.18, walkToJog), 3.28 + Math.max(0, s - 6.6) * 0.25, jogToSprint);
  return base * heightScale;
}

/**
 * Evaluates one foot's sagittal position (z), aerial lift (yLift), foot pitch, toe roll,
 * and ground contact weight for normalized cycle phase u in [0, 1), smoothly adapting
 * duty factor (stance fraction) from brisk walking (0.56) -> jog (0.43) -> sprint (0.34).
 */
function evaluateCourierFoot(u, stepHalf, liftHeight, stanceFrac, moveBlend, jogBlend, sprintBlend) {
  const phase = ((u % 1) + 1) % 1;
  let z = 0;
  let yLift = 0;
  let footPitch = 0;
  let toePitch = 0;
  let contact = 1;

  if (phase < stanceFrac) {
    const p = phase / stanceFrac;
    // Slightly faster rear sweep in running so mid-stance aligns cleanly under hip
    z = stepHalf * (1 - 2 * p);
    yLift = 0;
    contact = 1;

    if (p < 0.16) {
      // Heel-strike in walk -> midfoot/forefoot strike in jog/sprint
      const k = 1 - p / 0.16;
      const strikeAngle = mix(-0.19, -0.05, jogBlend * 0.7 + sprintBlend * 0.3);
      footPitch = strikeAngle * k * k;
      toePitch = 0.07 * k * (1 - jogBlend * 0.6);
    } else if (p > 0.66) {
      // Crisp push-off / toe-off roll
      const toeT = (p - 0.66) / 0.34;
      const ease = toeT * toeT;
      footPitch = mix(0.32, 0.50, jogBlend * 0.5 + sprintBlend * 0.5) * ease;
      toePitch = -mix(0.28, 0.40, jogBlend * 0.5 + sprintBlend * 0.5) * ease;
      yLift = mix(0.015, 0.024, sprintBlend) * ease;
      contact = 1 - ease * 0.65;
    }
  } else {
    const s = (phase - stanceFrac) / Math.max(0.05, 1 - stanceFrac);
    const ease = s * s * (3 - 2 * s);
    z = stepHalf * (-1 + 2 * ease);

    // High rear recovery kick & athletic knee drive in jog/sprint
    const arc = Math.sin(s * PI);
    const kickBoost = 1 + (0.25 * jogBlend + 0.45 * sprintBlend) * Math.sin(clamp(s * 1.4, 0, 1) * PI);
    yLift = liftHeight * Math.pow(arc, 1.05) * kickBoost;
    contact = 0;

    // Plantarflexed toe-off sweeping into dorsiflexed pre-strike
    const pushDown = mix(0.26, 0.52, jogBlend * 0.45 + sprintBlend * 0.55);
    const strikeUp = mix(-0.18, -0.08, sprintBlend);
    footPitch = pushDown * Math.pow(1 - s, 1.35) + strikeUp * Math.pow(s, 1.65);
    toePitch = -0.14 * Math.pow(1 - s, 1.4) + 0.06 * Math.pow(s, 1.5);
  }

  return {
    z: z * moveBlend,
    yLift: yLift * moveBlend,
    footPitch: footPitch * moveBlend,
    toePitch: toePitch * moveBlend,
    contact: moveBlend < 0.04 ? 1 : contact,
  };
}

/**
 * Stateful locomotion controller so `stepPhase` advances continuously from `distance`
 * without sliding when transitioning between idle, walk (2.2), jog (3.6), and sprint (6.6 m/s),
 * while smoothing heading turn rate, slope pitch, and expressive gaze cues.
 */
export function createAvatarMotion({ heightScale = 1.0 } = {}) {
  let initialized = false;
  let stepPhase = 0;
  let prevDistance = 0;
  let prevYaw = PI;
  let smoothSpeed = 0;
  let smoothYawRate = 0;
  let smoothSlope = 0;

  function step({
    speed = 0,
    distance = 0,
    yaw = PI,
    dt = 1 / 60,
    time = 0,
    reduce = false,
    slope = 0,
  } = {}) {
    const t = Number.isFinite(time) ? time : 0;
    const rawSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 0;
    const dist = Number.isFinite(distance) ? distance : prevDistance;
    const heading = Number.isFinite(yaw) ? yaw : prevYaw;
    const rawSlope = Number.isFinite(slope) ? clamp(slope, -0.55, 0.55) : 0;
    const stepDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.12) : 0;

    if (!initialized) {
      initialized = true;
      prevDistance = dist;
      prevYaw = heading;
      smoothSpeed = rawSpeed;
      smoothSlope = rawSlope;
      smoothYawRate = 0;
      const stride = strideLengthForSpeed(rawSpeed, heightScale);
      stepPhase = (((dist / Math.max(0.5, stride)) % 1) + 1) % 1;
    } else {
      const ds = dist - prevDistance;
      prevDistance = dist;

      // Exponential smoothing for responsive, jitter-free regime blends
      const kSpeed = stepDt > 0 ? 1 - Math.exp(-stepDt * 12) : 1;
      const kTurn = stepDt > 0 ? 1 - Math.exp(-stepDt * 10) : 1;
      const kSlope = stepDt > 0 ? 1 - Math.exp(-stepDt * 9) : 1;
      smoothSpeed += (rawSpeed - smoothSpeed) * kSpeed;
      smoothSlope += (rawSlope - smoothSlope) * kSlope;

      const dYaw = wrapAngle(heading - prevYaw);
      prevYaw = heading;
      const instYawRate = stepDt > 1e-4 ? clamp(dYaw / stepDt, -4.5, 4.5) : 0;
      smoothYawRate += (instYawRate - smoothYawRate) * kTurn;

      const stride = strideLengthForSpeed(Math.max(rawSpeed, smoothSpeed), heightScale);
      if (ds >= 0 && ds < 4.5) {
        stepPhase = (((stepPhase + ds / Math.max(0.5, stride)) % 1) + 1) % 1;
      } else if (ds < -1e-4 || ds >= 4.5) {
        // Explicit seek / teleport reset
        stepPhase = (((dist / Math.max(0.5, stride)) % 1) + 1) % 1;
      }
    }

    // Regime weights: idle -> walk (2.2) -> jog (3.6) -> sprint (6.6 m/s)
    const moveBlend = smooth(0.06, 0.52, smoothSpeed);
    const jogBlend = smooth(2.45, 3.65, smoothSpeed);
    const sprintBlend = smooth(4.35, 6.45, smoothSpeed);
    const idleFactor = 1 - moveBlend;
    const motionAmp = reduce ? 0.32 : 1.0;

    // Stride geometry smoothly interpolates across walk -> jog -> sprint
    const stepHalf = mix(mix(0.34, 0.44, jogBlend), 0.55, sprintBlend);
    const stanceFrac = mix(mix(0.57, 0.43, jogBlend), 0.34, sprintBlend);
    const slopeAngle = Math.atan(smoothSlope);
    const uphillLift = Math.max(0, smoothSlope) * 0.065;
    const liftHeight = mix(mix(0.072, 0.140, jogBlend), 0.215, sprintBlend) + uphillLift;

    const tauPhi = stepPhase * TAU;
    const leftFoot = evaluateCourierFoot(stepPhase, stepHalf, liftHeight, stanceFrac, moveBlend, jogBlend, sprintBlend);
    const rightFoot = evaluateCourierFoot(stepPhase + 0.5, stepHalf, liftHeight, stanceFrac, moveBlend, jogBlend, sprintBlend);

    // Breathing & relaxed athletic contrapposto idle
    const breathFreq = mix(1.42, 2.85, jogBlend * 0.5 + sprintBlend * 0.5);
    const breathPhase = t * breathFreq;
    const breath = Math.sin(breathPhase) * mix(0.0055, 0.0085, sprintBlend) * (reduce ? 0.4 : 1.0);
    const idleSway = Math.sin(t * 0.62) * 0.015 * idleFactor * motionAmp;

    // Pelvis vertical bounce:
    // - Walk: subtle low double-frequency bob (down at contact, up at mid-stance)
    // - Jog / Sprint: crisp spring-mass bounce with slight airborne rise during double flight
    const walkBob = -0.020 * Math.cos(tauPhi * 2) - 0.010;
    const runBounce = -0.036 * Math.cos(tauPhi * 2) + 0.008;
    const sprintBounce = -0.048 * Math.cos(tauPhi * 2) + 0.016;
    const pelvisBob = mix(mix(walkBob, runBounce, jogBlend), sprintBounce, sprintBlend) * moveBlend * motionAmp;

    // Slight hip crouch on slopes so feet comfortably reach uphill/downhill steps without locking knees
    const slopeDrop = -Math.abs(smoothSlope) * 0.042;
    const pelvisSway = Math.sin(tauPhi) * mix(0.025, 0.016, sprintBlend) * moveBlend * motionAmp;
    const pelvisX = pelvisSway + idleSway + 0.014 * idleFactor;
    const pelvisY = GAIT_DIMS.HIP_Y + pelvisBob + slopeDrop - 0.016 * sprintBlend;

    // Turn banking roll (lean naturally into turns during jog/sprint!)
    const turnBank = clamp(-smoothYawRate * mix(0.035, 0.085, jogBlend * 0.5 + sprintBlend * 0.5), -0.17, 0.17) * moveBlend * motionAmp;

    // Pelvis roll & yaw counter-rotating against thoracic chest
    const pelvisRoll = (-Math.sin(tauPhi) * mix(0.048, 0.068, sprintBlend) * moveBlend + 0.024 * idleFactor) * motionAmp + turnBank * 0.42;
    const pelvisYaw = (Math.sin(tauPhi) * mix(0.095, 0.165, sprintBlend) * moveBlend - 0.042 * idleFactor) * motionAmp;
    const torsoTwistYaw = -Math.sin(tauPhi) * mix(0.135, 0.240, sprintBlend) * moveBlend * motionAmp;

    // Forward lean scales naturally with speed (upright poised idle -> athletic 14 deg sprint drive) + slope adaptation
    const baseLean = mix(mix(0.018, 0.075, moveBlend), mix(0.145, 0.245, sprintBlend), jogBlend);
    const slopeLean = smoothSlope >= 0 ? slopeAngle * 0.42 : slopeAngle * 0.24;
    const torsoLeanPitch = clamp(baseLean + slopeLean, -0.08, 0.38);

    const torsoSideRoll =
      (-Math.sin(tauPhi) * mix(0.032, 0.048, sprintBlend) * moveBlend - idleSway * 0.5 - pelvisRoll * 0.45) * motionAmp +
      turnBank * 0.85;

    // Hip centers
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

    // Stance width narrows slightly during jog/sprint for crisp athletic foot placement
    const stanceHalfX = GAIT_DIMS.HIP_HALF_X + mix(0.012, -0.014, jogBlend * 0.6 + sprintBlend * 0.4);
    const idleStagger = 0.055 * idleFactor;

    const leftZ = leftFoot.z - idleStagger * 0.45 + 0.018 * idleFactor;
    const rightZ = rightFoot.z + idleStagger * 0.45 - 0.015 * idleFactor;

    // Exact ramp elevation beneath each foot so soles stay planted on sloped walkways & station ramps!
    const leftSlopeY = (leftZ * smoothSlope) / Math.max(0.8, heightScale);
    const rightSlopeY = (rightZ * smoothSlope) / Math.max(0.8, heightScale);

    const leftAnkle = {
      x: stanceHalfX,
      y: GAIT_DIMS.SOLE_OFFSET + leftFoot.yLift + leftSlopeY,
      z: leftZ,
    };
    const rightAnkle = {
      x: -stanceHalfX,
      y: GAIT_DIMS.SOLE_OFFSET + rightFoot.yLift + rightSlopeY,
      z: rightZ,
    };

    const leftLeg = solveLegIK(leftHip, leftAnkle);
    const rightLeg = solveLegIK(rightHip, rightAnkle);

    // Match planted shoe sole pitch cleanly to ramp angle (-slopeAngle lifts toe uphill, lowers downhill)
    const leftFootPitch = leftFoot.footPitch - slopeAngle * leftFoot.contact;
    const rightFootPitch = rightFoot.footPitch - slopeAngle * rightFoot.contact;
    const leftYawOut = 0.11 * idleFactor + 0.035 * moveBlend * (1 - sprintBlend * 0.5);
    const rightYawOut = -(0.10 * idleFactor + 0.035 * moveBlend * (1 - sprintBlend * 0.5));

    // Opposite athletic arm drive (walk swing -> bent 90 deg jog/sprint pump)
    const armAmp = mix(mix(0.36, 0.54, jogBlend), 0.86, sprintBlend) * moveBlend * (reduce ? 0.55 : 1.0);
    const leftArmSwing = -Math.cos(tauPhi) * armAmp;
    const rightArmSwing = Math.cos(tauPhi) * armAmp;

    function buildArm(side, swingPitch) {
      const baseElbow = mix(mix(0.24, 1.38, jogBlend), 1.66, sprintBlend);
      const dynamicElbow = Math.max(0, swingPitch) * mix(0.45, 0.34, jogBlend) - Math.max(0, -swingPitch) * 0.22 * jogBlend;
      const elbowBend = clamp(baseElbow * moveBlend + 0.20 * idleFactor + dynamicElbow, 0.14, 2.02);

      // Keep arms cleanly outside the ink-blue jacket & Claude's illuminated compact backpack envelope
      // (flaring rear-swinging elbows slightly outward during jog/sprint so forearms never clip the pack!)
      const backSwing = Math.max(0, -swingPitch);
      const abductRz = side * (mix(0.068, 0.112, sprintBlend) + 0.020 * moveBlend + 0.065 * backSwing * (jogBlend * 0.5 + sprintBlend * 0.5));
      // Forearms drive slightly inward in front of chest on forward drive, and stay outboard of pack on rear swing
      const upperYaw = -side * (0.04 + (0.14 * jogBlend + 0.22 * sprintBlend) * Math.max(0, swingPitch) - 0.18 * backSwing * (jogBlend * 0.5 + sprintBlend * 0.5));
      const forearmPronation = side * mix(0.22, 0.08, jogBlend);
      const fingerCurl = mix(0.28, mix(0.62, 0.78, sprintBlend), jogBlend * moveBlend);

      const upperPitch = swingPitch - (0.06 * jogBlend + 0.10 * sprintBlend) * moveBlend;
      return {
        upperPitch,
        forearmPitch: upperPitch + elbowBend,
        upperRx: -upperPitch,
        forearmRx: -(upperPitch + elbowBend),
        abductRz,
        upperYaw,
        forearmPronation,
        wristPitch: -0.05 * Math.cos(tauPhi) * side * moveBlend,
        wristYaw: 0,
        fingerCurl,
        thumbPose: sprintBlend > 0.45 && moveBlend > 0.5 ? 'grip' : 'relaxed',
        clavicleLift: breath * 0.85 + swingPitch * mix(0.016, 0.026, sprintBlend),
        clavicleProtract: swingPitch * mix(0.022, 0.036, sprintBlend),
      };
    }

    const leftArm = buildArm(+1, leftArmSwing);
    const rightArm = buildArm(-1, rightArmSwing);

    // Expressive courier head & close-up portrait gaze (eyes lead turns + curious idle look-around)
    const turnLookYaw = clamp(smoothYawRate * 0.22, -0.42, 0.42) * moveBlend;
    const idleCycle = ((t * 0.11) % 1 + 1) % 1;
    const glanceL = smooth(0.18, 0.30, idleCycle) * (1 - smooth(0.42, 0.56, idleCycle));
    const glanceR = smooth(0.64, 0.76, idleCycle) * (1 - smooth(0.86, 0.96, idleCycle));
    const idleHeadYaw = (0.24 * glanceL - 0.22 * glanceR + 0.05 * Math.sin(t * 0.48)) * idleFactor * motionAmp;
    const idleHeadPitch = (-0.04 * (glanceL + glanceR) + 0.025 * Math.cos(t * 0.54)) * idleFactor * motionAmp;

    // Slight eyes-upward poise when sprinting forward so hero looks down the boulevard, not at the pavement
    const headYaw = clamp(turnLookYaw + idleHeadYaw, -0.62, 0.62);
    const headPitch = clamp(-0.04 * sprintBlend - slopeAngle * 0.35 + idleHeadPitch, -0.26, 0.26);
    const headRoll = clamp(turnBank * 0.32 + Math.sin(t * 0.38) * 0.018 * idleFactor * motionAmp, -0.10, 0.10);

    // Eyes lead turns & idle glances in millimetres ([-4.3, +4.3] X, [-2, +2] Y)
    const eyeLeadL = smooth(0.14, 0.24, idleCycle) * (1 - smooth(0.38, 0.52, idleCycle));
    const eyeLeadR = smooth(0.60, 0.70, idleCycle) * (1 - smooth(0.82, 0.92, idleCycle));
    const eyeX = clamp(
      smoothYawRate * 1.45 * moveBlend + (eyeLeadL * 2.8 - eyeLeadR * 2.8) * idleFactor,
      -4.3,
      4.3,
    );
    const eyeY = clamp(0.35 * (eyeLeadL + eyeLeadR) * idleFactor + 0.30 * sprintBlend, -2.0, 2.0);
    const smile = clamp(0.14 + 0.12 * (glanceL + glanceR) * idleFactor - 0.06 * sprintBlend, 0.06, 0.40);

    // Approximate neck coordinates (player.js snaps exact portrait neck from 2-bone CHEST->NECK matrix!)
    const neckH = GAIT_DIMS.NECK_Y - GAIT_DIMS.HIP_Y;
    const pose = {
      pelvis: { x: pelvisX, y: pelvisY, z: 0, yaw: pelvisYaw, roll: pelvisRoll },
      spine: {
        yaw: torsoTwistYaw * 0.46,
        rx: torsoLeanPitch * 0.48,
        rz: torsoSideRoll * 0.45,
        breath,
      },
      torso: {
        yaw: pelvisYaw + torsoTwistYaw,
        rx: torsoLeanPitch,
        rz: torsoSideRoll,
      },
      neck: {
        x: pelvisX - Math.sin(torsoSideRoll) * neckH,
        y: pelvisY + neckH * Math.cos(torsoLeanPitch) + breath,
        z: neckH * Math.sin(torsoLeanPitch),
      },
      head: {
        yaw: headYaw,
        rx: headPitch,
        rz: headRoll,
        smile,
        eyeX,
        eyeY,
      },
      leftLeg,
      rightLeg,
      leftFoot: {
        ...leftFoot,
        footPitch: leftFootPitch,
        yawOffset: leftYawOut,
      },
      rightFoot: {
        ...rightFoot,
        footPitch: rightFootPitch,
        yawOffset: rightYawOut,
      },
      leftArm,
      rightArm,
    };

    // Flight factor (0 when planted, up to ~0.45 at sprint aerial peak) for subtle contact shadow modulation
    const groundContact = Math.max(leftFoot.contact, rightFoot.contact);

    return {
      pose,
      stepPhase,
      slopeAngle,
      groundContact,
      regimes: { moveBlend, jogBlend, sprintBlend },
    };
  }

  return { step };
}
