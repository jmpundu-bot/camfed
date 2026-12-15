(() => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  const show = text => {
    let notice = document.getElementById('networkNotice');
    if (!notice) {
      notice = document.createElement('div'); notice.id = 'networkNotice'; notice.setAttribute('role','status'); notice.setAttribute('aria-live','polite');
      Object.assign(notice.style,{position:'fixed',zIndex:'10000',top:'0',left:'0',right:'0',padding:'10px 14px',textAlign:'center',font:'600 14px Arial,sans-serif',background:'#7f1d1d',color:'#fff'});
      document.body.appendChild(notice);
    }
    notice.textContent = text; notice.hidden = !text;
  };
  window.addEventListener('offline', () => show('Connection lost. This page is available, but saving and live data need a connection.'));
  window.addEventListener('online', () => { show('Connection restored. You can retry your last action.'); setTimeout(() => show(''), 5000); });
  if (!navigator.onLine) show('Connection lost. This page is available, but saving and live data need a connection.');
})();