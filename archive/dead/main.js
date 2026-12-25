const form = document.querySelector('#login-form');
const pwdInput = document.querySelector('#password');
const message = document.querySelector('#login-message');
const protectedContent = document.querySelector('#protected-content');

// SHA-256 hash of your password.
// Replace this with your actual password hash.
const PASSWORD_HASH = 'fc49b2e0ab5da9d05206032204ae9f72d28a0e359203132032096668cc4b35de';

let logined = false;

/**
 * Calculates the SHA-256 hash of a string.
 * @param {string} value
 * @returns {string}
 */
function hashPassword(value) {
  const sha = new jsSHA('SHA-256', 'TEXT');
  sha.update(value);
  return sha.getHash('HEX');
}

/**
 * Checks whether the supplied password is correct.
 * @param {string} password
 * @returns {boolean}
 */
function verifyPassword(password) {
  return hashPassword(password) === PASSWORD_HASH;
}

/**
 * Updates the login state and interface.
 * @param {boolean} state
 */
function setLoginState(state) {
  logined = state;

  form.hidden = state;
  protectedContent.hidden = !state;

  if (!state) {
    pwdInput.value = '';
    message.textContent = '';
  }
}

// Login
form.addEventListener('submit', event => {
  event.preventDefault();

  const password = pwdInput.value;

  if (!password) {
    message.textContent = 'Please enter your password.';
    pwdInput.focus();
    return;
  }

  if (!verifyPassword(password)) {
    message.textContent = 'Incorrect password.';
    pwdInput.select();
    return;
  }

  message.textContent = '';
  setLoginState(true);
  onSuccess();
});

function deadLoop() {
  protectedContent.textContent += 'dead ';
  setTimeout(deadLoop, 250);
}

function onSuccess() {
  document.body.style.background = 'red';
  deadLoop();
}