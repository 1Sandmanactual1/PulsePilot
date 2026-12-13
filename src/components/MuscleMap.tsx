/**
 * MuscleMap — anatomy base image + traced SVG region overlay.
 *
 * The overlay regions are intentionally traced to the anatomy assets instead of
 * broad ovals/boxes, so exercise targets land on the actual visible muscles.
 */

import React, { useMemo } from 'react';
import { View, Image } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

const FRONT_W = 247;
const BACK_W = 233;
const IMG_H = 597;

const P = 0.78;  // primary opacity
const S = 0.42;  // secondary opacity

const C = {
  yellow: '#22C55E',
  red:    '#22C55E',
  green:  '#22C55E',
  blue:   '#22C55E',
  orange: '#22C55E',
  cyan:   '#22C55E',
  purple: '#22C55E',
  pink:   '#22C55E',
  lime:   '#22C55E',
  teal:   '#22C55E',
};

type ViewSide = 'front' | 'back';
interface MuscleMapProps {
  primaryMuscles:   string[];
  secondaryMuscles: string[];
  view?:  ViewSide;
  width?: number;
}

function normalizeMuscleName(name: string): string[] {
  const n = name.toLowerCase().trim();
  const map: Record<string, string[]> = {
    'rectus abdominis':     ['abs-ul','abs-ur','abs-ml','abs-mr','abs-ll','abs-lr'],
    'transverse abdominis': ['abs-ul','abs-ur','abs-ml','abs-mr','abs-ll','abs-lr'],
    'abs':                  ['abs-ul','abs-ur','abs-ml','abs-mr','abs-ll','abs-lr'],
    'core':                 ['abs-ul','abs-ur','abs-ml','abs-mr','abs-ll','abs-lr'],
    'lower rectus abdominis': ['abs-ll','abs-lr'],
    'serratus anterior':    ['serratus-l','serratus-r'],
    'obliques':             ['obliques-l','obliques-r'],
    'external obliques':    ['obliques-l','obliques-r'],
    'internal obliques':    ['obliques-l','obliques-r'],
    'quadratus lumborum':   ['obliques-l','obliques-r'],
    'hip flexors':          ['tfl-l','tfl-r'],
    'tensor fasciae latae': ['tfl-l','tfl-r'],
    'chest':                ['chest-l','chest-r'],
    'pectorals':            ['chest-l','chest-r'],
    'pectoralis major':     ['chest-l','chest-r'],
    'upper pectoralis major': ['chest-l','chest-r'],
    'lower pectoralis major': ['chest-l','chest-r'],
    'upper chest':          ['chest-l','chest-r'],
    'lower chest':          ['chest-l','chest-r'],
    'front delts':          ['front-delts-l','front-delts-r'],
    'anterior deltoid':     ['front-delts-l','front-delts-r'],
    'anterior delts':       ['front-delts-l','front-delts-r'],
    'medial delts':         ['lat-delt-l','lat-delt-r'],
    'lateral delts':        ['front-delts-l','front-delts-r','lat-delt-l','lat-delt-r'],
    'deltoid':              ['front-delts-l','front-delts-r'],
    'delts':                ['front-delts-l','front-delts-r','lat-delt-l','lat-delt-r','rear-delts-l','rear-delts-r'],
    'shoulders':            ['front-delts-l','front-delts-r'],
    'rear delts':           ['rear-delts-l','rear-delts-r'],
    'posterior deltoid':    ['rear-delts-l','rear-delts-r'],
    'biceps':               ['biceps-l','biceps-r'],
    'biceps brachii':       ['biceps-l','biceps-r'],
    'brachialis':           ['biceps-l','biceps-r'],
    'triceps':              ['triceps-l','triceps-r'],
    'triceps brachii':      ['triceps-l','triceps-r'],
    'triceps lateral head': ['triceps-l','triceps-r'],
    'triceps medial head':  ['triceps-l','triceps-r'],
    'triceps long head':    ['triceps-l','triceps-r'],
    'lateral head':         ['triceps-l','triceps-r'],
    'medial head':          ['triceps-l','triceps-r'],
    'long head':            ['triceps-l','triceps-r'],
    'forearms':             ['forearms-l','forearms-r'],
    'forearm flexors':      ['forearms-l','forearms-r'],
    'forearm extensors':    ['forearms-l','forearms-r'],
    'brachioradialis':      ['forearms-l','forearms-r'],
    'pronators':            ['forearms-l','forearms-r'],
    'supinators':           ['forearms-l','forearms-r'],
    'grip':                 ['forearms-l','forearms-r'],
    'upper traps':          ['upper-traps'],
    'mid traps':            ['mid-traps-l','mid-traps-r'],
    'lower traps':          ['lower-traps-l','lower-traps-r'],
    'trapezius':            ['upper-traps','mid-traps-l','mid-traps-r'],
    'upper back':           ['upper-traps','rhomboids'],
    'rhomboids':            ['rhomboids'],
    'external rotators':    ['infra-l','infra-r','teres-minor-l','teres-minor-r'],
    'infraspinatus':        ['infra-l','infra-r'],
    'teres minor':          ['teres-minor-l','teres-minor-r'],
    'teres major':          ['teres-major-l','teres-major-r'],
    'lats':                 ['lats-l','lats-r'],
    'latissimus dorsi':     ['lats-l','lats-r'],
    'mid back':             ['lats-l','lats-r','rhomboids'],
    'spinal erectors':      ['erectors-l','erectors-r'],
    'erector spinae':       ['erectors-l','erectors-r'],
    'lower back':           ['erectors-l','erectors-r'],
    'glutes':               ['glute-max-l','glute-max-r'],
    'glute max':            ['glute-max-l','glute-max-r'],
    'gluteus maximus':      ['glute-max-l','glute-max-r'],
    'glute medius':         ['glute-med-l','glute-med-r'],
    'gluteus medius':       ['glute-med-l','glute-med-r'],
    'quads':                ['vl-l','rf-l','vm-l','vl-r','rf-r','vm-r'],
    'quadriceps':           ['vl-l','rf-l','vm-l','vl-r','rf-r','vm-r'],
    'legs':                 ['vl-l','rf-l','vm-l','vl-r','rf-r','vm-r','bf-l','bf-r','semi-l','semi-r','gastroc-l','gastroc-r'],
    'vastus lateralis':     ['vl-l','vl-r'],
    'rectus femoris':       ['rf-l','rf-r'],
    'vastus medialis':      ['vm-l','vm-r'],
    'adductors':            ['add-l','add-r'],
    'sartorius':            ['sart-l','sart-r'],
    'hamstrings':           ['bf-l','bf-r','semi-l','semi-r'],
    'biceps femoris':       ['bf-l','bf-r'],
    'semitendinosus':       ['semi-l','semi-r'],
    'calves':               ['gastroc-l','gastroc-r','soleus-l','soleus-r'],
    'gastrocnemius':        ['gastroc-l','gastroc-r'],
    'soleus':               ['soleus-l','soleus-r'],
    'tibialis anterior':    ['tib-l','tib-r'],
  };
  return map[n] || [];
}

function getIds(muscles: string[]): Set<string> {
  const ids = new Set<string>();
  muscles.forEach(m => normalizeMuscleName(m).forEach(id => ids.add(id)));
  return ids;
}

function hl(id: string, p: Set<string>, s: Set<string>, color: string) {
  if (p.has(id)) return { fill: color, fillOpacity: P };
  if (s.has(id)) return { fill: color, fillOpacity: S };
  return { fill: color, fillOpacity: 0 };
}

// ─── FRONT OVERLAY ─────────────────────────────────────────────────────────
// Coordinates in 247×597 space, calibrated from hand-painted muscle reference

function FrontOverlay({ p, s }: { p: Set<string>; s: Set<string> }) {
  return (
    <G>
      {/* FRONT DELTOIDS — shoulder caps */}
      <Path d="M95,115 L 78,112 L 68,116 L 60,122 L 55,132 L 54,141 L 52,144 L 56,158 L 58,158 L 70,144 L 73,133 L 84,122 L 95,118 Z" {...hl('front-delts-l', p, s, C.yellow)} />
      <Path d="M160,115 L 160,118 L 170,122 L 184,136 L 186,146 L 198,159 L 201,152 L 201,130 L 197,122 L 184,112 Z" {...hl('front-delts-r', p, s, C.yellow)} />

      {/* LATERAL DELTOID — outer shoulder */}
      <Path d="M46,148 C39,157 35,171 35,186 C38,197 46,205 56,208 C64,205 70,197 73,186 C73,171 67,157 58,148 C54,146 50,146 46,148 Z" {...hl('lat-delt-l', p, s, C.pink)} />
      <Path d="M201,148 C208,157 212,171 212,186 C209,197 201,205 191,208 C183,205 177,197 174,186 C174,171 180,157 189,148 C193,146 197,146 201,148 Z" {...hl('lat-delt-r', p, s, C.pink)} />

      {/* CHEST — pectoralis major */}
      <Path d="M75,139 L 77,156 L 87,173 L 93,176 L 105,177 L 118,169 L 121,163 L 120,155 L 117,155 L 111,150 L 95,143 L 79,138 Z" {...hl('chest-l', p, s, C.red)} />
      <Path d="M178,139 L 168,138 L 137,149 L 127,157 L 130,169 L 135,173 L 145,176 L 163,173 L 176,157 L 178,152 Z" {...hl('chest-r', p, s, C.red)} />

      {/* BICEPS — upper arm */}
      <Path d="M71,147 L 64,151 L 60,157 L 52,178 L 51,210 L 54,217 L 60,213 L 61,209 L 63,211 L 66,209 L 67,201 L 72,192 L 71,188 L 74,181 L 76,166 L 74,153 Z" {...hl('biceps-l', p, s, C.blue)} />
      <Path d="M183,147 L 180,163 L 183,194 L 188,208 L 193,211 L 193,214 L 196,217 L 201,217 L 204,207 L 204,180 L 194,156 L 188,148 Z" {...hl('biceps-r', p, s, C.blue)} />

      {/* FOREARMS */}
      <Path d="M45,202 L 40,221 L 39,261 L 37,272 L 51,242 L 52,246 L 48,264 L 59,249 L 60,254 L 58,259 L 61,257 L 69,239 L 72,226 L 70,221 L 69,224 L 68,220 L 64,217 L 56,226 L 54,232 L 53,216 L 49,212 Z" {...hl('forearms-l', p, s, C.orange)} />
      <Path d="M209,202 L 200,221 L 199,239 L 196,226 L 190,217 L 186,220 L 185,225 L 183,222 L 185,240 L 192,260 L 192,249 L 199,261 L 201,261 L 200,244 L 212,273 L 211,228 L 213,225 L 213,217 Z" {...hl('forearms-r', p, s, C.orange)} />

      {/* SERRATUS ANTERIOR — ribcage fingers */}
      <Path d="M121,152 L 120,140 L 115,131 L 116,121 L 106,123 L 96,128 L 83,130 L 79,136 L 80,138 L 105,146 L 117,154 L 120,154 Z" {...hl('serratus-l', p, s, C.cyan)} />
      <Path d="M127,153 L 129,148 L 134,149 L 160,139 L 178,136 L 167,130 L 138,122 L 134,126 L 133,132 L 129,138 Z" {...hl('serratus-r', p, s, C.cyan)} />

      {/* ABS — 6-pack: 2 columns × 3 rows */}
      <Path d="M120,172 L 111,173 L 99,183 L 98,202 L 104,202 L 99,206 L 99,215 L 121,215 L 123,212 L 123,195 L 117,195 L 112,198 L 109,197 L 120,191 L 122,188 L 122,174 Z" {...hl('abs-ul', p, s, C.green)} />
      <Path d="M128,172 L 126,175 L 126,188 L 140,198 L 138,199 L 130,194 L 127,195 L 126,214 L 149,215 L 149,206 L 143,202 L 144,200 L 149,202 L 149,182 L 147,178 L 141,175 Z" {...hl('abs-ur', p, s, C.lime)} />
      <Path d="M98,222 L 98,233 L 102,239 L 120,238 L 123,235 L 122,218 L 109,218 Z" {...hl('abs-ml', p, s, C.green)} />
      <Path d="M126,219 L 126,236 L 129,239 L 149,238 L 148,221 L 141,218 Z" {...hl('abs-mr', p, s, C.lime)} />
      <Path d="M100,241 L 101,258 L 104,264 L 107,279 L 123,279 L 123,246 L 120,245 L 118,241 Z" {...hl('abs-ll', p, s, C.green)} />
      <Path d="M130,241 L 125,247 L 125,279 L 142,279 L 148,261 L 148,242 Z" {...hl('abs-lr', p, s, C.lime)} />

      {/* OBLIQUES — external oblique, diagonal side bands */}
      <Path d="M83,235 L 83,254 L 91,266 L 95,268 L 94,245 Z M89,182 L 83,185 L 83,190 L 81,186 L 79,186 L 79,189 L 83,194 L 82,197 L 85,202 L 82,203 L 84,214 L 87,219 L 85,221 L 84,231 L 91,239 L 94,239 L 94,230 L 88,223 L 89,221 L 93,222 L 92,212 L 89,208 L 93,206 L 93,197 L 90,193 L 94,189 L 94,182 Z M79,170 L 80,183 L 84,183 L 93,178 Z" {...hl('obliques-l', p, s, C.orange)} />
      <Path d="M172,238 L 172,244 L 167,254 L 164,253 L 167,245 L 164,249 L 163,247 L 159,247 L 160,242 L 153,246 L 153,275 L 156,275 L 161,265 L 170,256 L 172,252 Z M176,169 L 154,177 L 158,180 L 154,181 L 155,191 L 167,191 L 168,189 L 171,194 L 165,201 L 159,198 L 160,194 L 163,193 L 160,193 L 155,198 L 156,208 L 159,208 L 162,205 L 164,206 L 156,213 L 155,223 L 160,225 L 155,230 L 155,237 L 157,239 L 161,239 L 163,237 L 165,238 L 170,231 L 170,224 L 168,229 L 166,227 L 167,225 L 164,227 L 162,225 L 165,221 L 163,220 L 166,217 L 167,218 L 166,217 L 168,215 L 170,216 L 168,215 L 172,204 L 167,202 L 170,200 L 170,195 L 175,193 L 176,183 L 172,187 L 171,185 L 165,184 L 176,179 Z" {...hl('obliques-r', p, s, C.orange)} />

      {/* TFL / HIP FLEXORS */}
      <Path d="M108,281 L 117,303 L 121,308 L 123,308 L 123,281 Z" {...hl('tfl-l', p, s, C.purple)} />
      <Path d="M141,281 L 138,288 L 137,281 L 125,281 L 125,308 L 132,308 L 136,296 L 135,297 L 134,294 L 136,292 L 137,293 Z" {...hl('tfl-r', p, s, C.purple)} />

      {/* VASTUS LATERALIS — outer quad */}
      <Path d="M90,292 L 87,294 L 77,313 L 73,329 L 72,344 L 73,383 L 81,400 L 87,400 L 88,402 L 97,356 L 97,341 L 93,323 Z" {...hl('vl-l', p, s, C.blue)} />
      <Path d="M161,292 L 159,322 L 155,334 L 155,364 L 163,396 L 166,400 L 167,396 L 168,398 L 174,398 L 177,395 L 181,385 L 180,336 L 173,313 L 164,294 Z" {...hl('vl-r', p, s, C.blue)} />

      {/* RECTUS FEMORIS — center quad strip */}
      <Path d="M90,276 L 94,323 L 98,333 L 100,349 L 102,351 L 110,392 L 110,408 L 105,419 L 105,424 L 111,424 L 114,411 L 112,391 L 113,375 L 105,328 L 101,317 L 99,295 L 93,279 Z" {...hl('rf-l', p, s, C.green)} />
      <Path d="M159,281 L 153,296 L 144,343 L 143,414 L 147,424 L 149,424 L 150,421 L 146,410 L 146,375 L 156,327 L 157,310 L 159,306 Z" {...hl('rf-r', p, s, C.lime)} />

      {/* VASTUS MEDIALIS — teardrop above knee */}
      <Path d="M100,350 L 96,377 L 91,395 L 92,412 L 96,419 L 105,417 L 109,407 L 109,393 L 107,390 L 103,360 Z M102,287 L 101,307 L 104,308 L 103,319 L 105,321 L 107,315 L 109,314 L 109,306 L 106,302 L 106,292 Z" {...hl('vm-l', p, s, C.yellow)} />
      <Path d="M152,347 L 148,370 L 148,411 L 153,418 L 159,419 L 162,410 L 162,394 L 153,362 Z M149,286 L 144,295 L 144,300 L 146,303 L 143,303 L 143,313 L 147,317 L 148,310 L 145,304 L 149,304 Z" {...hl('vm-r', p, s, C.yellow)} />

      {/* SARTORIUS — diagonal ribbon across thigh */}
      <Path d="M109,315 L 106,322 L 106,332 L 109,341 L 110,354 L 113,354 L 117,345 L 117,328 L 114,319 L 111,315 Z" {...hl('sart-l', p, s, C.purple)} />
      <Path d="M144,315 L 141,316 L 138,324 L 138,351 L 140,356 L 139,359 L 141,361 L 140,363 L 143,359 L 143,343 L 147,327 L 146,317 L 145,318 Z" {...hl('sart-r', p, s, C.purple)} />

      {/* ADDUCTORS */}
      <Path d="M116,245 L 117,255 L 118,249 L 119,256 L 117,264 L 115,251 L 115,260 L 113,260 L 113,252 L 113,293 L 121,308 L 125,308 L 125,266 L 123,255 L 124,265 L 122,265 L 121,256 L 121,261 L 119,261 L 120,247 L 123,246 Z" {...hl('add-l', p, s, C.teal)} />
      <Path d="M128,245 L 126,247 L 125,256 L 125,308 L 132,308 L 136,296 L 135,297 L 134,294 L 138,291 L 138,278 L 136,278 L 138,270 L 137,273 L 134,269 L 131,276 L 131,265 L 131,269 L 129,272 L 128,271 Z" {...hl('add-r', p, s, C.teal)} />

      {/* TIBIALIS ANTERIOR — front shin */}
      <Path d="M81,438 L 81,448 L 79,453 L 79,476 L 81,491 L 89,519 L 86,506 L 89,504 L 90,500 L 91,502 L 88,483 L 87,463 L 83,448 L 83,438 Z" {...hl('tib-l', p, s, C.cyan)} />
      <Path d="M178,450 L 173,467 L 173,483 L 175,485 L 172,491 L 173,494 L 169,511 L 167,511 L 168,514 L 166,517 L 166,523 L 170,523 L 180,479 L 180,454 Z" {...hl('tib-r', p, s, C.cyan)} />

      {/* GASTROCNEMIUS — visible at shin sides from front */}
      <Path d="M81,438 L 81,448 L 79,453 L 79,476 L 81,491 L 91,523 L 94,523 L 94,514 L 91,507 L 91,497 L 88,483 L 88,468 L 83,448 L 83,438 Z" {...hl('gastroc-l', p, s, C.teal)} />
      <Path d="M178,450 L 173,467 L 171,494 L 169,497 L 166,523 L 170,523 L 180,479 L 180,454 Z" {...hl('gastroc-r', p, s, C.teal)} />
    </G>
  );
}

// ─── BACK OVERLAY ──────────────────────────────────────────────────────────
// anatomy-back.png is right half of anatomy source — same 247×597 coordinate space

function BackOverlay({ p, s }: { p: Set<string>; s: Set<string> }) {
  return (
    <G>
      {/* UPPER TRAPS */}
      <Path d="M116,100 C128,103 165,114 196,132 C204,142 200,154 190,162 C172,172 146,178 116,180 C86,178 60,172 42,162 C32,154 28,142 36,132 C67,114 104,103 116,100 Z"
        {...hl('upper-traps', p, s, C.yellow)} />

      {/* MID TRAPS — serrated traced shape */}
      <Path d="M79,118 C88,113 105,116 116,126 L116,157 C104,164 88,163 75,155 C70,143 71,126 79,118 Z"
        {...hl('mid-traps-l', p, s, C.blue)} />
      <Path d="M154,118 C145,113 128,116 117,126 L117,157 C129,164 145,163 158,155 C163,143 162,126 154,118 Z"
        {...hl('mid-traps-r', p, s, C.blue)} />

      {/* LOWER TRAPS */}
      <Path d="M82,176 C95,181 109,193 116,209 C108,228 95,240 82,247 C76,232 77,204 82,176 Z"
        {...hl('lower-traps-l', p, s, C.cyan)} />
      <Path d="M151,176 C138,181 124,193 117,209 C125,228 138,240 151,247 C157,232 156,204 151,176 Z"
        {...hl('lower-traps-r', p, s, C.cyan)} />

      {/* REAR DELTS */}
      <Path d="M57,110 C44,110 34,118 33,130 C31,142 38,152 51,156 C65,160 80,152 84,140 C88,128 80,112 57,110 Z"
        {...hl('rear-delts-l', p, s, C.orange)} />
      <Path d="M176,110 C189,110 199,118 200,130 C202,142 195,152 182,156 C168,160 153,152 149,140 C145,128 153,112 176,110 Z"
        {...hl('rear-delts-r', p, s, C.orange)} />

      {/* INFRASPINATUS */}
      <Path d="M57,166 C66,160 92,160 105,170 C112,180 108,197 98,206 C86,211 66,208 56,199 C47,191 46,174 57,166 Z"
        {...hl('infra-l', p, s, C.pink)} />
      <Path d="M176,166 C167,160 141,160 128,170 C121,180 125,197 135,206 C147,211 167,208 177,199 C186,191 187,174 176,166 Z"
        {...hl('infra-r', p, s, C.pink)} />

      {/* TERES MAJOR / MINOR */}
      <Path d="M84,207 C76,209 72,215 74,221 C76,227 84,231 94,229 C103,227 108,220 105,213 C101,207 91,205 84,207 Z"
        {...hl('teres-minor-l', p, s, C.cyan)} />
      <Path d="M149,207 C157,209 161,215 159,221 C157,227 149,231 139,229 C130,227 125,220 128,213 C132,207 142,205 149,207 Z"
        {...hl('teres-minor-r', p, s, C.cyan)} />
      <Path d="M72,227 C64,230 60,237 63,245 C66,252 76,256 88,253 C99,250 104,242 100,234 C96,226 82,223 72,227 Z"
        {...hl('teres-major-l', p, s, C.teal)} />
      <Path d="M161,227 C169,230 173,237 170,245 C167,252 157,256 145,253 C134,250 129,242 133,234 C137,226 151,223 161,227 Z"
        {...hl('teres-major-r', p, s, C.teal)} />

      {/* RHOMBOIDS */}
      <Path d="M91,134 C98,136 104,140 111,143 C111,151 110,159 110,167 C103,165 97,162 94,157 C91,150 89,142 91,134 Z"
        {...hl('rhomboids', p, s, C.purple)} />
      <Path d="M142,134 C135,136 129,140 122,143 C122,151 123,159 123,167 C130,165 136,162 139,157 C142,150 144,142 142,134 Z"
        {...hl('rhomboids', p, s, C.purple)} />

      {/* LATS — large wings */}
      <Path d="M63,170 C51,187 45,214 47,244 C49,270 58,292 74,302 C91,291 99,263 100,230 C96,201 84,178 68,170 Z"
        {...hl('lats-l', p, s, C.green)} />
      <Path d="M170,170 C182,187 188,214 186,244 C184,270 175,292 159,302 C142,291 134,263 133,230 C137,201 149,178 165,170 Z"
        {...hl('lats-r', p, s, C.green)} />

      {/* ERECTOR SPINAE — narrow pillars beside spine */}
      <Rect x="98" y="200" width="12" height="124" rx="6" {...hl('erectors-l', p, s, C.orange)} />
      <Rect x="123" y="200" width="12" height="124" rx="6" {...hl('erectors-r', p, s, C.orange)} />

      {/* TRICEPS */}
      <Path d="M46,153 C40,159 36,170 34,184 C32,195 31,205 33,211 C36,216 41,215 44,209 C47,200 49,188 52,177 C55,166 54,155 51,151 C49,151 47,152 46,153 Z"
        {...hl('triceps-l', p, s, C.blue)} />
      <Path d="M187,153 C193,159 197,170 199,184 C201,195 202,205 200,211 C197,216 192,215 189,209 C186,200 184,188 181,177 C178,166 179,155 182,151 C184,151 186,152 187,153 Z"
        {...hl('triceps-r', p, s, C.blue)} />

      {/* FOREARMS */}
      <Path d="M50,248 C44,246 34,252 28,264 C24,275 27,286 35,292 C42,297 52,295 57,287 C63,276 59,258 50,248 Z"
        {...hl('forearms-l', p, s, C.cyan)} />
      <Path d="M183,248 C189,246 199,252 205,264 C209,275 206,286 198,292 C191,297 181,295 176,287 C170,276 174,258 183,248 Z"
        {...hl('forearms-r', p, s, C.cyan)} />

      {/* GLUTE MEDIUS */}
      <Path d="M56,286 C66,279 82,283 91,297 C87,312 76,322 61,319 C53,310 50,295 56,286 Z"
        {...hl('glute-med-l', p, s, C.lime)} />
      <Path d="M177,286 C167,279 151,283 142,297 C146,312 157,322 172,319 C180,310 183,295 177,286 Z"
        {...hl('glute-med-r', p, s, C.lime)} />

      {/* GLUTEUS MAXIMUS */}
      <Path d="M44,304 C58,289 94,290 107,312 C105,333 91,348 70,351 C51,346 39,329 42,310 Z"
        {...hl('glute-max-l', p, s, C.yellow)} />
      <Path d="M189,304 C175,289 139,290 126,312 C128,333 142,348 163,351 C182,346 194,329 191,310 Z"
        {...hl('glute-max-r', p, s, C.yellow)} />

      {/* BICEPS FEMORIS — outer hamstring */}
      <Path d="M65,342 C59,344 54,356 52,374 C50,392 52,418 57,440 C59,456 63,462 68,460 C73,458 77,446 77,424 C77,400 75,376 72,358 C69,346 68,340 65,342 Z"
        {...hl('bf-l', p, s, C.blue)} />
      <Path d="M168,342 C174,344 179,356 181,374 C183,392 181,418 176,440 C174,456 170,462 165,460 C160,458 156,446 156,424 C156,400 158,376 161,358 C164,346 165,340 168,342 Z"
        {...hl('bf-r', p, s, C.blue)} />

      {/* SEMITENDINOSUS — inner hamstring */}
      <Path d="M89,342 C83,344 79,356 77,374 C76,392 77,418 81,440 C83,456 88,462 93,460 C98,458 102,446 101,424 C101,400 99,376 97,358 C94,346 92,340 89,342 Z"
        {...hl('semi-l', p, s, C.purple)} />
      <Path d="M144,342 C150,344 154,356 156,374 C157,392 156,418 152,440 C150,456 145,462 140,460 C135,458 131,446 132,424 C132,400 134,376 136,358 C139,346 141,340 144,342 Z"
        {...hl('semi-r', p, s, C.purple)} />

      {/* GASTROCNEMIUS — calf */}
      <Path d="M74,460 C65,463 58,476 58,493 C59,510 66,525 74,529 C81,527 88,517 87,499 C86,481 80,463 74,460 Z"
        {...hl('gastroc-l', p, s, C.green)} />
      <Path d="M159,460 C168,463 175,476 175,493 C174,510 167,525 159,529 C152,527 145,517 146,499 C147,481 153,463 159,460 Z"
        {...hl('gastroc-r', p, s, C.green)} />

      {/* SOLEUS */}
      <Path d="M68,516 C62,518 57,526 58,535 C59,543 65,549 72,548 C79,547 84,540 82,531 C80,522 74,514 68,516 Z"
        {...hl('soleus-l', p, s, C.teal)} />
      <Path d="M165,516 C171,518 176,526 175,535 C174,543 168,549 161,548 C154,547 149,540 151,531 C153,522 159,514 165,516 Z"
        {...hl('soleus-r', p, s, C.teal)} />
    </G>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export function MuscleMap({
  primaryMuscles,
  secondaryMuscles,
  view = 'front',
  width = 50,
}: MuscleMapProps) {
  const primary   = useMemo(() => getIds(primaryMuscles),   [primaryMuscles]);
  const secondary = useMemo(() => getIds(secondaryMuscles), [secondaryMuscles]);

  const imageWidth = view === 'front' ? FRONT_W : BACK_W;
  const imageSource = view === 'front'
    ? require('../../assets/anatomy-front.png')
    : require('../../assets/anatomy-back.png');
  const h = width * (IMG_H / imageWidth);

  return (
    <View style={{ width, height: h, position: 'relative', overflow: 'hidden' }}>
        <Image
          source={imageSource}
          style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
          resizeMode="stretch"
        />
        <Svg
          width={width}
          height={h}
          viewBox={`0 0 ${imageWidth} ${IMG_H}`}
          style={{ position: 'absolute', top: 0, left: 0 }}
        >
          {view === 'front'
            ? <FrontOverlay p={primary} s={secondary} />
            : <BackOverlay  p={primary} s={secondary} />
          }
        </Svg>
    </View>
  );
}

export default MuscleMap;
