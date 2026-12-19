(() => {
  const showLoadingError = reason => {
    window.__loadingFailed = true;
    window.__loadingErrorMessage = reason && reason.message ? reason.message : '로딩 오류 — 새로고침해 주세요';
    const loader = document.getElementById('loading');
    if (!loader || loader.hidden) return;
    loader.classList.add('has-error');
    loader.setAttribute('aria-label', '게임 로딩 오류');
    const label = document.getElementById('loadingLabel');
    if (label) label.textContent = '로딩 오류 — 새로고침해 주세요';
    const start = document.getElementById('start');
    if (start) {
      start.disabled = true;
      const text = start.querySelector('b');
      if (text) text.textContent = '오류가 발생했습니다';
    }
    if (reason) console.error('Startup loading error:', reason);
  };

  window.showLoadingError = showLoadingError;
  window.addEventListener('error', event => {
    if (event instanceof ErrorEvent) showLoadingError(event.error || event.message);
  });
  window.addEventListener('unhandledrejection', event => showLoadingError(event.reason));
})();
