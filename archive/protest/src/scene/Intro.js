const PAGES = [
  '2026년 12월 24일,\n혐규가 코딩하는 중에 갑자기\n게임물관리위원회가 들어와 공문이 날아왔다.',
  '시민들이 혐규 오락실에\n게관위 때문에 공문이 날아왔다는 소식을 듣고\n게관위 앞에서 시위했다.',
];

/** Full-screen prologue: types each page, then waits for "다음". SKIP (or Esc) jumps to the title screen; "시작하기" there starts the scene. */
export default class Intro {
  constructor(sound, onDone = () => {}) {
    this.onDone = onDone;
    this.root = document.getElementById('intro');
    this.text = document.getElementById('intro-text');
    this.next = document.getElementById('intro-next');
    this.active = !!this.root;
    if (!this.root) return; // no prologue markup: start right away
    this.next.onclick = () => this.advance();
    document.getElementById('intro-skip').onclick = () => this.showMenu();
    this.menu = document.getElementById('menu');
    document.getElementById('menu-start').onclick = () => this.finish();
    this.onKey = e => e.key === 'Escape' && this.showMenu();
    addEventListener('keydown', this.onKey);
    this.sound = sound;
    this.hint = document.getElementById('intro-hint');
    this.hint.hidden = !sound.typingBlocked();
    this.onGesture = e => {
      const wasBlocked = sound.typingBlocked();
      sound.unlockTyping();
      this.hint.hidden = true;
      // a tap on the background replays the page so it is heard from the start
      if (wasBlocked && !e.target?.closest?.('button')) this.show(this.page);
    };
    this.root.addEventListener('pointerdown', this.onGesture);
    addEventListener('keydown', this.onGesture);
    this.show(0);
  }

  show(page) {
    this.page = page;
    this.count = 0;
    clearInterval(this.timer);
    this.next.textContent = '다음';
    this.text.textContent = '';
    this.timer = setInterval(() => {
      this.text.textContent = PAGES[page].slice(0, ++this.count);
      this.sound.typeKey(PAGES[page][this.count - 1]);
      if (this.count >= PAGES[page].length) this.complete();
    }, 55);
  }

  complete() {
    clearInterval(this.timer);
    this.count = PAGES[this.page].length;
    this.text.textContent = PAGES[this.page];
  }

  /** First press shows the whole page, the next one moves on. */
  advance() {
    if (this.count < PAGES[this.page].length) this.complete();
    else if (this.page < PAGES.length - 1) this.show(this.page + 1);
    else this.showMenu();
  }

  /** The prologue is over: logo and buttons. The scene stays paused until "시작하기". */
  showMenu() {
    clearInterval(this.timer);
    removeEventListener('keydown', this.onKey);
    removeEventListener('keydown', this.onGesture);
    this.sound.stopTyping();
    this.root.remove();
    this.menu.hidden = false;
    document.getElementById('menu-start').focus();
  }

  finish() {
    if (!this.active) return;
    this.active = false;
    this.menu.remove();
    this.onDone();
  }
}