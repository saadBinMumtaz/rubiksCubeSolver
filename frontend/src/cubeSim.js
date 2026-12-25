// Exact JS port of backend/moves.py for computing real cube states along search graph paths
const FACES = ["U", "R", "F", "D", "L", "B"];

export function cloneCube(cube) {
  if (!cube || !cube.U) return null;
  const copy = {};
  for (let i = 0; i < FACES.length; i++) {
    const f = FACES[i];
    copy[f] = cube[f].map((row) => row.slice());
  }
  return copy;
}

export function extractFrontFaceFromCube(cube) {
  if (!cube || !Array.isArray(cube.F)) return null;
  const cells = [];
  for (let r = 0; r < cube.F.length; r++) {
    for (let c = 0; c < cube.F[r].length; c++) {
      cells.push(cube.F[r][c]);
    }
  }
  return cells;
}

function rotateFaceClockwise(face) {
  const n = face.length;
  const out = Array.from({ length: n }, () => Array(n));
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      out[c][n - 1 - r] = face[r][c];
    }
  }
  return out;
}

function getRow(face, r) {
  return face[r].slice();
}

function setRow(face, r, vals) {
  for (let c = 0; c < face.length; c++) face[r][c] = vals[c];
}

function getCol(face, c) {
  const out = [];
  for (let r = 0; r < face.length; r++) out.push(face[r][c]);
  return out;
}

function setCol(face, c, vals) {
  for (let r = 0; r < face.length; r++) face[r][c] = vals[r];
}

function rev(arr) {
  return arr.slice().reverse();
}

function turnOuterOnce(cube, face) {
  const last = cube.U.length - 1;
  cube[face] = rotateFaceClockwise(cube[face]);

  if (face === "U") {
    const topF = getRow(cube.F, 0);
    const topR = getRow(cube.R, 0);
    const topB = getRow(cube.B, 0);
    const topL = getRow(cube.L, 0);
    setRow(cube.F, 0, topR);
    setRow(cube.R, 0, topB);
    setRow(cube.B, 0, topL);
    setRow(cube.L, 0, topF);
  } else if (face === "R") {
    const rightF = getCol(cube.F, last);
    const rightU = getCol(cube.U, last);
    const leftB = getCol(cube.B, 0);
    const rightD = getCol(cube.D, last);
    setCol(cube.U, last, rightF);
    setCol(cube.B, 0, rev(rightU));
    setCol(cube.D, last, rev(leftB));
    setCol(cube.F, last, rightD);
  } else if (face === "F") {
    const bottomU = getRow(cube.U, last);
    const leftR = getCol(cube.R, 0);
    const topD = getRow(cube.D, 0);
    const rightL = getCol(cube.L, last);
    setCol(cube.R, 0, bottomU);
    setRow(cube.D, 0, rev(leftR));
    setCol(cube.L, last, topD);
    setRow(cube.U, last, rev(rightL));
  } else if (face === "D") {
    const bottomF = getRow(cube.F, last);
    const bottomR = getRow(cube.R, last);
    const bottomB = getRow(cube.B, last);
    const bottomL = getRow(cube.L, last);
    setRow(cube.R, last, bottomF);
    setRow(cube.B, last, bottomR);
    setRow(cube.L, last, bottomB);
    setRow(cube.F, last, bottomL);
  } else if (face === "L") {
    const leftU = getCol(cube.U, 0);
    const leftF = getCol(cube.F, 0);
    const leftD = getCol(cube.D, 0);
    const rightB = getCol(cube.B, last);
    setCol(cube.F, 0, leftU);
    setCol(cube.D, 0, leftF);
    setCol(cube.B, last, rev(leftD));
    setCol(cube.U, 0, rev(rightB));
  } else if (face === "B") {
    const topU = getRow(cube.U, 0);
    const rightR = getCol(cube.R, last);
    const bottomD = getRow(cube.D, last);
    const leftL = getCol(cube.L, 0);
    setRow(cube.U, 0, rightR);
    setCol(cube.R, last, rev(bottomD));
    setRow(cube.D, last, leftL);
    setCol(cube.L, 0, rev(topU));
  }
}

function turnInnerOnce(cube, face, layer) {
  const n = cube.U.length;
  const depth = layer - 1;
  const opp = n - 1 - depth;

  if (face === "U") {
    const rowF = getRow(cube.F, depth);
    const rowR = getRow(cube.R, depth);
    const rowB = getRow(cube.B, depth);
    const rowL = getRow(cube.L, depth);
    setRow(cube.F, depth, rowR);
    setRow(cube.R, depth, rowB);
    setRow(cube.B, depth, rowL);
    setRow(cube.L, depth, rowF);
  } else if (face === "D") {
    const rowF = getRow(cube.F, opp);
    const rowR = getRow(cube.R, opp);
    const rowB = getRow(cube.B, opp);
    const rowL = getRow(cube.L, opp);
    setRow(cube.R, opp, rowF);
    setRow(cube.B, opp, rowR);
    setRow(cube.L, opp, rowB);
    setRow(cube.F, opp, rowL);
  } else if (face === "R") {
    const colF = getCol(cube.F, opp);
    const colU = getCol(cube.U, opp);
    const colB = getCol(cube.B, depth);
    const colD = getCol(cube.D, opp);
    setCol(cube.U, opp, colF);
    setCol(cube.B, depth, rev(colU));
    setCol(cube.D, opp, rev(colB));
    setCol(cube.F, opp, colD);
  } else if (face === "L") {
    const colU = getCol(cube.U, depth);
    const colF = getCol(cube.F, depth);
    const colD = getCol(cube.D, depth);
    const colB = getCol(cube.B, opp);
    setCol(cube.F, depth, colU);
    setCol(cube.D, depth, colF);
    setCol(cube.B, opp, rev(colD));
    setCol(cube.U, depth, rev(colB));
  } else if (face === "F") {
    const rowU = getRow(cube.U, opp);
    const colR = getCol(cube.R, depth);
    const rowD = getRow(cube.D, depth);
    const colL = getCol(cube.L, opp);
    setCol(cube.R, depth, rowU);
    setRow(cube.D, depth, rev(colR));
    setCol(cube.L, opp, rowD);
    setRow(cube.U, opp, rev(colL));
  } else if (face === "B") {
    const rowU = getRow(cube.U, depth);
    const colR = getCol(cube.R, opp);
    const rowD = getRow(cube.D, opp);
    const colL = getCol(cube.L, depth);
    setRow(cube.U, depth, colR);
    setCol(cube.R, opp, rev(rowD));
    setRow(cube.D, opp, colL);
    setCol(cube.L, depth, rev(rowU));
  }
}

export function applyMoveInPlace(cube, moveText) {
  if (!cube || !moveText) return;
  const text = moveText.trim();
  if (!text) return;

  let layer = 1;
  let rest = text;
  if (text[0] >= "0" && text[0] <= "9") {
    layer = Number(text[0]);
    rest = text.slice(1);
  }
  const face = rest[0];
  const suffix = rest.slice(1);
  const times = suffix === "" ? 1 : suffix === "2" ? 2 : suffix === "'" ? 3 : 0;
  if (!times || !FACES.includes(face)) return;

  for (let i = 0; i < times; i++) {
    if (layer === 1) turnOuterOnce(cube, face);
    else turnInnerOnce(cube, face, layer);
  }
}

export function applyMovesToCube(startCube, moves) {
  const cube = cloneCube(startCube);
  if (!cube) return null;
  if (!Array.isArray(moves)) return cube;
  for (let i = 0; i < moves.length; i++) {
    applyMoveInPlace(cube, moves[i]);
  }
  return cube;
}
