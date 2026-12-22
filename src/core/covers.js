// The cover colours a buyer can choose from. The first one is used when nothing is chosen.
// `ground` carries cream letters and is also the colour of letters on cream, so it must stay dark. `soft` is the "&" on `shape`.
export const COVERS = {
  clay: { name: 'Clay', ground: '#a8452e', shape: '#b9573d', soft: '#f2cdb6' },
  peacock: { name: 'Peacock', ground: '#1d5c5a', shape: '#2f726e', soft: '#b9ded5' },
  night: { name: 'Night', ground: '#2a3966', shape: '#3e4e80', soft: '#c5cff0' },
  rose: { name: 'Rose', ground: '#97305a', shape: '#ab4870', soft: '#f5c8d8' },
};
export const FIRST_COVER = Object.keys(COVERS)[0];
