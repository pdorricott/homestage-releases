/* Friend edition: SoundCloud is not part of this build. Inert stand-ins for what the rest of the app calls. */
'use strict';
let SC = { active: false, st: null, stAt: 0, status: null, lists: new Map(), playFail: null, engine: null, enabled: false };
let SC_CANT = {};
let scApplyState = () => {}, scBig = () => null, scBuiltin = () => false, scCurId = () => null, scCurUrl = () => null, scDo = async () => null;
let scInit = () => {}, scMainView = () => '', scNow = () => null, scPauseIfPlaying = () => {}, scPlayUrl = async () => {}, scPlayerHTML = () => '';
let scPlaying = () => false, scQueueHTML = () => '', scSearchView = () => '', scSettingsHTML = () => '', scSidebarCard = () => '', scToggle = () => {};
let scView = () => false, scYield = () => {};
