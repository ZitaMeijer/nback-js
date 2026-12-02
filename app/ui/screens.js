import { $, $$, render, fill, sleep, waitClick, waitChoice, escapeHtml, requestFullscreen } from './dom.js';
import { play } from './audio.js';
import { USERNAME_RE, PIN_RE, normalizeUsername } from '../data/index.js';

const PROFESSOR = 'static/Professor.png';

/** Professor-style narrative screen: professor avatar, speech card, optional picture, one button. */
export async function professor({ html, image, imageClass = 'story-image', button, extra = '' }) {
  render(`
    <div class="story">
      <div class="story-professor"><img src="${PROFESSOR}" alt=""></div>
      <div class="story-card">
        <div class="story-text">${html}</div>
        ${image ? `<img src="${escapeHtml(image)}" alt="" class="${imageClass}">` : ''}
        ${extra}
        ${button ? `<div class="story-actions"><button class="btn btn-primary" id="continue">${button}</button></div>` : ''}
      </div>
    </div>`);
  if (button) await waitClick('#continue');
}

export async function fullscreenPrompt(strings) {
  render(`
    <div class="centered splash">
      <img src="static/Dragonstone.png" alt="" class="splash-logo">
      <h1>${strings.title}</h1>
      <button class="btn btn-primary btn-lg" id="continue">${strings.ui.fullscreen}</button>
    </div>`);
  await waitClick('#continue');
  requestFullscreen();
}

/** Login / register form. Resolves with the user object from the backend. */
export function loginScreen({ strings, backend, language, studyCodeRequired }) {
  const L = strings.login;
  return new Promise((resolve) => {
    let mode = 'login';
    const draw = () => {
      render(`
        <div class="login-box">
          <img src="static/Professor.png" alt="" class="login-avatar">
          <h2>${L.title}</h2>
          <p>${L.intro}</p>
          <div class="tabs">
            <button class="tab ${mode === 'login' ? 'active' : ''}" data-mode="login">${L.tabLogin}</button>
            <button class="tab ${mode === 'register' ? 'active' : ''}" data-mode="register">${L.tabRegister}</button>
          </div>
          <form id="login-form" autocomplete="off">
            <label>${L.username}<input name="username" type="text" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="32" required>
              <small>${L.usernameHelp}</small></label>
            <label>${L.pin}<input name="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required>
              ${mode === 'register' ? `<small>${L.pinHelp}</small>` : ''}</label>
            ${mode === 'register' ? `<label>${L.pinRepeat}<input name="pin2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" required></label>` : ''}
            ${mode === 'register' && studyCodeRequired ? `<label>${L.studyCode}<input name="studyCode" type="text" autocapitalize="none" required><small>${L.studyCodeHelp}</small></label>` : ''}
            <div class="form-error" id="form-error" hidden></div>
            <button class="btn btn-primary" id="submit" type="submit">${mode === 'login' ? L.loginButton : L.registerButton}</button>
          </form>
        </div>`);
      $$('.tab').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; draw(); }));
      $('#login-form').addEventListener('submit', onSubmit);
      $('input[name=username]').focus();
    };
    const showError = (code) => {
      const el = $('#form-error');
      el.textContent = L.errors[code] || strings.ui.error;
      el.hidden = false;
      $('#submit').disabled = false;
    };
    const onSubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const username = normalizeUsername(f.get('username'));
      const pin = String(f.get('pin') || '').trim();
      if (!USERNAME_RE.test(username)) return showError('username');
      if (!PIN_RE.test(pin)) return showError('pin');
      if (mode === 'register' && pin !== String(f.get('pin2') || '').trim()) return showError('pinMismatch');
      $('#submit').disabled = true;
      try {
        const user = mode === 'login'
          ? await backend.login({ username, pin })
          : await backend.register({ username, pin, language, studyCode: String(f.get('studyCode') || '').trim() });
        resolve(user);
      } catch (err) {
        showError(err.code || 'server');
      }
    };
    draw();
  });
}

/** Dragon collection overview for one family of stages. */
export async function collection({ strings, dragons, stage, part }) {
  render(`
    <div class="collection">
      <div class="collection-head">
        <h2>${fill(strings.collection.title, { part })}</h2>
        <p>${strings.collection.body}</p>
      </div>
    </div>`);
}