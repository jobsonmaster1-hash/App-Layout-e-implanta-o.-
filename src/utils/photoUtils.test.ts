import test from 'node:test';
import assert from 'node:assert/strict';
import { BookExtraPhoto, CutSheetItem, PhotoState } from '../types';
import {
  applyPhotoStateToBookExtra,
  applyPhotoStateToCutSheet,
  bookExtraToPhotoState,
  centerPhotoTransform,
  computePhotoImgStyle,
  cutSheetToPhotoState,
  normalizeRotationDeg,
  nudgePhotoPosition,
  rotatePhotoState,
  setPhotoFitMode,
} from './photoUtils';

const BASE_PHOTO: PhotoState = {
  src: 'data:image/png;base64,iVBORw0KGgo=',
  x: 0,
  y: 0,
  zoom: 1,
  stretchX: 1,
  stretchY: 1,
  rot90: 0,
  tilt: 0,
  fit: 'cover',
  locked: false,
};

test('normalizeRotationDeg snaps and wraps cleanly across 0..270', () => {
  assert.equal(normalizeRotationDeg(0), 0);
  assert.equal(normalizeRotationDeg(90), 90);
  assert.equal(normalizeRotationDeg(-90), 270);
  assert.equal(normalizeRotationDeg(360), 0);
  assert.equal(normalizeRotationDeg(450), 90);
});

test('rotatePhotoState rotates left/right in 90-degree steps', () => {
  const r1 = rotatePhotoState(BASE_PHOTO, 90);
  assert.equal(r1.rot90, 90);
  const r2 = rotatePhotoState(r1, 90);
  assert.equal(r2.rot90, 180);
  const rBack = rotatePhotoState(BASE_PHOTO, -90);
  assert.equal(rBack.rot90, 270);
});

test('nudgePhotoPosition moves up, down, left, right and clamps extremes', () => {
  const movedRightUp = nudgePhotoPosition(BASE_PHOTO, 16, -32);
  assert.equal(movedRightUp.x, 16);
  assert.equal(movedRightUp.y, -32);

  const clamped = nudgePhotoPosition(movedRightUp, 5000, -5000);
  assert.equal(clamped.x, 1200);
  assert.equal(clamped.y, -1200);
});

test('centerPhotoTransform resets pan, zoom, stretch, and tilt while keeping rotation', () => {
  const adjusted: PhotoState = {
    ...BASE_PHOTO,
    x: 48,
    y: -64,
    zoom: 1.6,
    stretchX: 1.2,
    stretchY: 0.9,
    tilt: 5,
    rot90: 90,
    fit: 'contain',
  };
  const centered = centerPhotoTransform(adjusted);
  assert.equal(centered.x, 0);
  assert.equal(centered.y, 0);
  assert.equal(centered.zoom, 1);
  assert.equal(centered.stretchX, 1);
  assert.equal(centered.stretchY, 1);
  assert.equal(centered.tilt, 0);
  assert.equal(centered.rot90, 90);
  assert.equal(centered.fit, 'contain');
});

test('setPhotoFitMode resets pan/zoom when stretch fill is selected', () => {
  const moved: PhotoState = { ...BASE_PHOTO, x: 25, y: -10, zoom: 1.4 };
  const contained = setPhotoFitMode(moved, 'contain');
  assert.equal(contained.fit, 'contain');
  assert.equal(contained.x, 25);

  const filled = setPhotoFitMode(moved, 'fill');
  assert.equal(filled.fit, 'fill');
  assert.equal(filled.x, 0);
  assert.equal(filled.y, 0);
  assert.equal(filled.zoom, 1);
});

test('computePhotoImgStyle swaps frame dimensions on 90/270 rotation and encodes transform', () => {
  const rotated: PhotoState = { ...BASE_PHOTO, rot90: 90, x: 18, y: -12, zoom: 1.25 };
  const style = computePhotoImgStyle(rotated, 300, 200);
  assert.equal(style.width, '200px');
  assert.equal(style.height, '300px');
  assert.ok(String(style.transform).includes('translate(18px, -12px)'));
  assert.ok(String(style.transform).includes('rotate(90deg)'));
  assert.ok(String(style.transform).includes('scale(1.25, 1.25)'));
});

test('CutSheetItem and BookExtraPhoto convert cleanly to and from PhotoState', () => {
  const sheet: CutSheetItem = {
    id: 'cs_1',
    code: '4829',
    name: 'BIFE ANCHO',
    protein: 'Bovinos',
    trayCode: 'B-3',
    trayBadgeLabel: 'BANDEJA B3',
    unitSpecLabel: 'Bife: máx. 120 g',
    unitWeightG: 120,
    pieceCount: 2,
    pieceUnitLabel: 'bifes',
    netWeightG: 240,
    tareG: 14,
    grossWeightG: 254,
    orientation: 'vertical',
    photoSrc: BASE_PHOTO.src,
    photoX: 32,
    photoY: -16,
    photoZoom: 1.35,
    photoRot90: 270,
    photoTilt: -2.5,
    photoFit: 'contain',
    sealTitle: 'SELO',
    sealPos: 'ESQ',
    labelTitle: 'ETIQUETA',
    labelPos: 'DIR',
    filmInstruction: 'PVC',
    tareDetail: '14 g',
  };

  const photo = cutSheetToPhotoState(sheet);
  assert.equal(photo.x, 32);
  assert.equal(photo.y, -16);
  assert.equal(photo.rot90, 270);
  assert.equal(photo.tilt, -2.5);
  assert.equal(photo.fit, 'contain');

  const updated = applyPhotoStateToCutSheet(sheet, rotatePhotoState(photo, 90));
  assert.equal(updated.photoRot90, 0);
  assert.equal(updated.photoX, 32);

  const extra: BookExtraPhoto = {
    id: 'ex_1',
    src: BASE_PHOTO.src!,
    title: 'Balcão Pós',
    category: 'Depois',
    caption: 'Alinhado',
    createdAt: '20/12/2026',
    rot90: 90,
    x: -20,
    y: 10,
  };
  const extraPhoto = bookExtraToPhotoState(extra);
  assert.equal(extraPhoto.rot90, 90);
  assert.equal(extraPhoto.x, -20);
  const centeredExtra = applyPhotoStateToBookExtra(extra, centerPhotoTransform(extraPhoto));
  assert.equal(centeredExtra.x, 0);
  assert.equal(centeredExtra.y, 0);
  assert.equal(centeredExtra.rot90, 90);
});
