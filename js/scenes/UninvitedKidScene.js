import * as THREE from 'three';
import BaseScene from './BaseScene.js';
import { Person } from '../objects/person.js';
import { lerp, lerpAngle, smooth01 } from '../utils/Math.js';
import { LAYOUT } from '../data/LAYOUT.js';

// Spatial layout (world units)
const KID_SPOT = new THREE.Vector3(0.25, LAYOUT.stageY, -3.45);
const KID_DOOR = new THREE.Vector3(.87, 0, -4.9); // Where the kid steps out from (adjust to the door's real position)
const BACK_YAW = Math.PI; // Heading that turns his back to the front (the audience / camera side)
const KID_WALK_HEADING = Math.atan2(KID_SPOT.x - KID_DOOR.x, KID_SPOT.z - KID_DOOR.z);
const MOM_ENTRY = new THREE.Vector3(5.7, 0, -3.9);
const MOM_EXIT = new THREE.Vector3(8.1, 0, -4.8);
const MOM_MEET_X = .6;
const KID_EXIT_OFFSET = new THREE.Vector2(-0.68, 0.1); // Where the kid ends up relative to the mother's exit

// Heading (yaw) of the walk from the meeting point to the exit; the mother used to face the wrong way here.
const EXIT_HEADING = Math.atan2(MOM_EXIT.x - MOM_MEET_X, MOM_EXIT.z - MOM_ENTRY.z);

// Timeline (seconds since the scene started)
const ARRIVE_AT = 3.4;
const GRAB_AT = 5.5;
const LEAVE_AT = 6.2;
const CROWD_RETURN_AT = 6.45;
const END_AT = 10.3;

// Phase durations (seconds)
const KID_ENTER_DURATION = 1.5; // Walk from the door to his spot
const KID_TURN_DURATION = 0.45; // Turn to face the front once he arrives
const KID_JUMP_AT = KID_ENTER_DURATION + KID_TURN_DURATION; // He starts jumping right after turning
const KID_JUMP_RAMP = 0.3;
const ARRIVE_DURATION = 1.55;
const GRAB_DURATION = 0.42;
const LEAVE_DURATION = 2.15;
const TURN_DURATION = 0.6; // How long both of them take to swing around toward the exit
const CROWD_RETURN_DURATION = 2.0;
const CROWD_TURN_DURATION = 0.45;
const CROWD_FLINCH_DURATION = 0.6;

// Misc tuning
const CROWD_NOTICE_AT = 0.5; // The crowd notices him as he steps out of the door
const CROWD_SMILE_THRESHOLD = 0.92; // Crowd starts smiling once it has mostly returned to its idle pose
const CROWD_DELAY_PER_UNIT = 0.08; // Seconds of reaction delay per world unit of distance from the kid
const CROWD_DELAY_MAX = 0.9;
const HANDS_RELEASE_BEFORE_END = 0.2;
const WALK_STEP = 0.8;
const EYE_HEIGHT = 1.2;
const KID_JUMP = 0.95;
const DRAG_WOBBLE = 0.04; // Sideways shake of the kid's body while he is being dragged
const HAND_SHAKE = 0.035; // How far the kid's trembling hands jitter while he is dragged out
const HAND_SHAKE_SPEED = 31;
const APOLOGY_RAMP = 0.6; // How quickly the mother switches from glaring at the kid to apologising
const SWEEP_SPEED = 1.6; // Speed at which her gaze sweeps across the crowd
const NOD_SPEED = 6.5; // Speed of the apologetic nods
const NOD_BOW = 0.1; // How far her body bows with each nod
const NOD_LOOK_DROP = 0.4; // How far her gaze dips with each nod

const LOOKS = {
  kid: { name: 'uninvited-kid', top: '#46a8dd', pants: '#405078', h: 0.69, w: 0.78, hairColor: '#493020' },
  mom: { name: 'angry-mother', fem: true, top: '#c94c45', hair: "long", pants: '#3e3540', h: 1.02, w: 1.0, hairColor: '#32231f', beard: false },
};

export default class UninvitedKidScene extends BaseScene {
  constructor(options) {
    super();
    this.kid = null;
    this.mom = null;
    this.crowdStarts = [];
    this.crowdDelays = [];
    this.crowdBounds = null;
    this.inject({ randomLook: () => null }, options);
  }

  canStart() {
    return super.canStart() && Boolean(this.CROWD?.list?.length);
  }

  onStart() {
    this.disposePeople();
    this.crowdStarts = this.snapshotCrowd();
    this.crowdDelays = this.computeCrowdDelays();
    this.crowdBounds = this.computeCrowdBounds();
    this.resetCrowdActions();
    this.kid = this.createPerson(3021, LOOKS.kid);
    this.mom = this.createPerson(9057, LOOKS.mom);
    this.kid.root.position.copy(KID_DOOR);
    this.kid.root.rotation.y = KID_WALK_HEADING;
    this.mom.root.position.copy(MOM_ENTRY);
    this.mom.root.rotation.y = -Math.PI / 2;
    this.kid.c.stand = this.mom.c.stand = 1;
    this.kid.c.groove = this.mom.c.groove = 0;
    this.kid.express('laugh', 0);
    this.mom.express('angry', 0);
    this.setMenu(false);
  }

  createPerson(seed, overrides) {
    // randomLook may return null (the default injected stub does), so fall back to an empty look.
    const person = new Person(Object.assign(this.randomLook(seed) ?? {}, overrides), { lod: 1 });
    this.SC.scene.add(person.root);
    return person;
  }

  // People near the kid notice first; the reaction ripples outward through the crowd.
  computeCrowdDelays() {
    return this.CROWD.list.map(({ p }) => CROWD_NOTICE_AT + Math.min(p.root.position.distanceTo(KID_SPOT) * CROWD_DELAY_PER_UNIT, CROWD_DELAY_MAX));
  }

  // The horizontal span of the audience, used by the mother's gaze when she looks over everyone to apologise.
  computeCrowdBounds() {
    let minX = Infinity;
    let maxX = -Infinity;
    let z = 0;
    let count = 0;
    for (const { p } of this.CROWD.list) {
      minX = Math.min(minX, p.root.position.x);
      maxX = Math.max(maxX, p.root.position.x);
      z += p.root.position.z;
      count++;
    }
    return count ? { minX, maxX, z: z / count } : null;
  }

  onUpdate(dt, t, beat) {
    const age = this.elapsed(t);
    const step = this.clampStep(dt);
    const { kid, mom } = this;
    if (!kid || !mom) {
      this.end(t);
      return;
    }

    const momArrive = smooth01((age - ARRIVE_AT) / ARRIVE_DURATION);
    const grab = smooth01((age - GRAB_AT) / GRAB_DURATION);
    const leave = smooth01((age - LEAVE_AT) / LEAVE_DURATION);
    const turn = smooth01((age - LEAVE_AT) / TURN_DURATION);
    const returnCrowd = smooth01((age - CROWD_RETURN_AT) / CROWD_RETURN_DURATION);

    // The kid's position does not depend on the mother, so it is placed first and the mother can face it.
    this.moveKid(age, t, grab, leave);
    this.updateMom(age, t, momArrive, leave, turn);
    this.poseKid(age, t, momArrive, grab, leave, turn);
    this.updateHands(age, t, grab);

    kid.update(step, t, beat);
    mom.update(step, t, beat);

    this.updateCrowd(age, step, t, beat, returnCrowd);

    if (age >= END_AT) this.end(t);
  }

  moveKid(age, t, grab, leave) {
    const { kid } = this;
    // He walks in from the door first, then (much later) gets dragged toward the exit.
    const enter = Math.min(age / KID_ENTER_DURATION, 1);
    const baseX = lerp(KID_DOOR.x, KID_SPOT.x, enter);
    const baseY = lerp(0, LAYOUT.stageY, enter);
    const baseZ = lerp(KID_DOOR.z, KID_SPOT.z, enter);
    // While being dragged his body shakes from side to side as he fights the grip.
    const wobble = Math.sin(t * 11) * DRAG_WOBBLE * grab;
    kid.root.position.set(lerp(baseX, MOM_EXIT.x + KID_EXIT_OFFSET.x, leave), lerp(baseY, 0, leave), lerp(baseZ, MOM_EXIT.z + KID_EXIT_OFFSET.y, leave) + wobble);
  }

  poseKid(age, t, momArrive, grab, leave, turn) {
    const { kid, mom } = this;
    const entering = age < KID_ENTER_DURATION;
    const walking = entering || (age > LEAVE_AT && leave < 1);

    // He walks out of the door, turns his back to the audience, and finally turns to his mother as she closes in.
    // Afterwards he is swung around toward the exit.
    const toMom = Math.atan2(mom.root.position.x - kid.root.position.x, mom.root.position.z - kid.root.position.z);
    const backTurn = smooth01((age - KID_ENTER_DURATION) / KID_TURN_DURATION);
    const facing = lerpAngle(lerpAngle(KID_WALK_HEADING, BACK_YAW, backTurn), toMom, momArrive);
    kid.root.rotation.y = lerpAngle(facing, EXIT_HEADING, turn);

    // He jumps happily with his back to the audience, but the jumping dies down as he realises who is coming.
    // Once grabbed he thrashes and screams; the thrash fades in with the grab instead of snapping on.
    const jumpIn = smooth01((age - KID_JUMP_AT) / KID_JUMP_RAMP);
    const idleLean = Math.sin(t * 5) * 0.035 * (1 - momArrive);
    const thrashLean = 0.24 + Math.sin(t * 13) * 0.09;
    kid.c.stand = 1;
    kid.c.groove = 0;
    kid.c.jump = age < GRAB_AT ? KID_JUMP * jumpIn * (1 - momArrive) : 0;
    kid.c.bounce = 0;
    kid.c.step = walking ? WALK_STEP : 0;
    kid.c.lean = lerp(idleLean, thrashLean, grab);
    kid.c.side = Math.sin(t * 11) * 0.24 * grab;
    kid.c.twist = Math.sin(t * 9) * 0.2 * grab;

    // His eyes stay straight ahead (away from the audience) until his mother comes into view.
    const aheadX = kid.root.position.x + Math.sin(BACK_YAW) * 5;
    const aheadZ = kid.root.position.z + Math.cos(BACK_YAW) * 5;
    kid.c.look.set(lerp(aheadX, mom.root.position.x, momArrive), EYE_HEIGHT, lerp(aheadZ, mom.root.position.z, momArrive));

    const face = age >= GRAB_AT ? 'scream' : 'laugh';
    if (kid.curFace !== face) kid.express(face, 0);
  }

  updateMom(age, t, momArrive, leave, turn) {
    const { kid, mom } = this;
    const leaving = age >= LEAVE_AT;

    const x = leaving ? lerp(MOM_MEET_X, MOM_EXIT.x, leave) : lerp(MOM_ENTRY.x, MOM_MEET_X, momArrive);
    const y = leaving ? lerp(LAYOUT.stageY, 0, leave) : lerp(0, LAYOUT.stageY, momArrive);
    mom.root.position.set(x, y, lerp(MOM_ENTRY.z, MOM_EXIT.z, leave));

    // She turns toward the kid while approaching, then swings around and walks off facing the exit.
    const facingKid = Math.atan2(kid.root.position.x - mom.root.position.x, kid.root.position.z - mom.root.position.z);
    const facing = lerpAngle(-Math.PI / 2, facingKid, momArrive);
    mom.root.rotation.y = lerpAngle(facing, EXIT_HEADING, turn);

    // Her fury builds as she approaches: a leaning-in posture with a slight tremble.
    const tremble = Math.sin(t * 17) * 0.015 * momArrive;

    // Once she has grabbed him, she stops glaring and apologises: her gaze sweeps over everyone
    // while she nods (a small bow of the body plus a dip of the head) as she drags him out.
    const apology = smooth01((age - GRAB_AT) / APOLOGY_RAMP);
    const nod = 0.5 + 0.5 * Math.sin(t * NOD_SPEED);
    const bounds = this.crowdBounds;
    const sweepX = bounds ? lerp(bounds.minX, bounds.maxX, 0.5 + 0.5 * Math.sin(age * SWEEP_SPEED)) : kid.root.position.x;
    const sweepZ = bounds ? bounds.z : kid.root.position.z;
    mom.c.stand = 1;
    mom.c.groove = 0;
    mom.c.jump = 0;
    mom.c.step = age >= ARRIVE_AT && (age < GRAB_AT || leave < 1) ? WALK_STEP : 0;
    mom.c.lean = (age >= GRAB_AT ? 0.18 : momArrive * 0.08) + tremble + NOD_BOW * nod * apology;
    mom.c.look.set(lerp(kid.root.position.x, sweepX, apology), lerp(EYE_HEIGHT, EYE_HEIGHT - NOD_LOOK_DROP * nod, apology), lerp(kid.root.position.z, sweepZ, apology));
    mom.express('angry', 0);
  }

  updateHands(age, t, grab) {
    const { kid, mom } = this;

    // World matrices must be current before local points are converted to world space.
    mom.root.updateMatrixWorld(true);
    kid.root.updateMatrixWorld(true);

    // His hands tremble against the grip; each axis jitters at its own phase so it looks like shaking, not sliding.
    const shake = (phase) => Math.sin(t * HAND_SHAKE_SPEED + phase) * HAND_SHAKE * grab;

    // Keep her hand at the child's ear as she marches away with him.
    if (age >= GRAB_AT && age < END_AT - HANDS_RELEASE_BEFORE_END) {
      mom.reach('R', kid.local(-0.12, 1.48 * kid.h, 0.02), null, null, 'fist');
      mom.rest('L');
      kid.reach('L', kid.local(-0.2 + shake(0), 1.32 * kid.h + shake(1.7), 0.16 + shake(3.1)), null, null, 'fist');
      kid.reach('R', kid.local(0.25 + shake(4.4), 1.55 * kid.h + shake(5.9), 0.12 + shake(2.3)), null, null, 'fist');
    } else {
      mom.rest('R');
      mom.rest('L');
      kid.rest('R');
      kid.rest('L');
    }
  }

  updateCrowd(age, step, t, beat, returnCrowd) {
    const lookX = this.kid.root.position.x;
    const lookZ = this.kid.root.position.z;
    const list = this.CROWD.list;

    // Everyone flinches backwards for a moment when the kid is grabbed.
    const flinch = smooth01((age - GRAB_AT) / 0.1) * (1 - smooth01((age - GRAB_AT - 0.1) / CROWD_FLINCH_DURATION));

    for (let i = 0; i < list.length; i++) {
      const member = list[i];
      const person = member.p;
      const start = this.crowdStarts[i];
      if (!start || !person.root.visible) continue;

      // Each person starts reacting after their own delay, so the turn ripples through the crowd.
      const delay = this.crowdDelays[i] ?? 0;
      const noticed = age >= delay;
      const attention = smooth01((age - delay) / CROWD_TURN_DURATION) * (1 - returnCrowd);

      // The audience turns to watch, then eases back to its original heading.
      const watchYaw = Math.atan2(lookX - person.root.position.x, lookZ - person.root.position.z);
      person.root.rotation.y = lerpAngle(start.yaw, watchYaw, attention);
      person.c.stand = 1;
      person.c.groove = 0;
      person.c.jump = 0;
      person.c.bounce = 0;
      person.c.step = 0;
      person.c.lean = 0.04 * attention - 0.05 * flinch * attention;
      if (noticed) person.c.look.set(lookX, 1.25, lookZ);

      // Resolve the face in a single place so it never flickers between states.
      if (noticed) {
        let face = age < GRAB_AT ? 'jawdrop' : 'disbelief';
        if (returnCrowd > CROWD_SMILE_THRESHOLD) face = 'smile';
        if (member.uninvitedFace !== face) {
          person.express(face, 0);
          member.uninvitedFace = face;
        }
      }

      person.update(step, t, beat);
      person.root.rotation.y = lerpAngle(person.root.rotation.y, start.yaw, returnCrowd);
    }
  }

  onEnd() {
    for (const member of this.CROWD?.list ?? []) {
      delete member.uninvitedFace;
    }
    this.crowdStarts = [];
    this.crowdDelays = [];
    this.crowdBounds = null;
    this.disposePeople();
    this.restoreMenu();
  }

  disposePeople() {
    for (const person of [this.kid, this.mom]) {
      if (!person) continue;
      this.SC?.scene?.remove(person.root);
      person.dispose?.();
    }
    this.kid = null;
    this.mom = null;
  }
}