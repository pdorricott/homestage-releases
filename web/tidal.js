/* Friend edition: TIDAL is not part of this build. Inert stand-ins for what the rest of the app calls. */
'use strict';
let TD = { active: false, st: null, stAt: 0, status: null, lists: new Map(), on: false };
let tdArtistNames = () => '', tdCurId = () => null, tdImg = () => null, tdNow = () => null, tdNormLine = () => '';
let tdLoudSync = () => {}, tdPauseIfPlaying = () => {}, tdPlaying = () => false, tdRefreshRows = () => {}, tdToggle = () => {};
let tdPlay = async () => {}, tdPost = async () => null;
let tdSearchPlaceholder = () => 'Search songs, artists, albums', tdView = () => false;
let tidalInit = () => {}, tidalPlayerHTML = () => '', tidalQueueHTML = () => '', tidalSearchView = () => '', tidalSettingsHTML = () => '', tidalSidebarCard = () => '', tidalView = () => '';
