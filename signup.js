// Early-access signups → private Google Sheet (via the Apps Script in apps-script/).
// Paste the Web App URL from Deploy → Manage deployments here:
const SIGNUP_ENDPOINT = '';

(() => {
  const ok = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  document.querySelectorAll('form.signup').forEach(form => {
    const input = form.querySelector('input[type=email]');
    const btn = form.querySelector('button');
    const msg = form.querySelector('.signup-msg');
    const say = (text, err) => { msg.textContent = text; msg.classList.toggle('err', !!err); };

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const email = input.value.trim();
      if (!ok(email)) { say('Please enter a valid email address.', true); input.focus(); return; }
      if (form.company.value) { form.classList.add('done'); say('You’re on the list.'); return; } // bot

      if (!SIGNUP_ENDPOINT) {   // not deployed yet: fall back to email
        location.href = `mailto:contact@artha.cc?subject=Early%20access&body=${encodeURIComponent(email)}`;
        return;
      }
      btn.disabled = true; say('');
      try {
        const body = new URLSearchParams({
          email, source: form.dataset.source || '', page: location.href, referrer: document.referrer,
        });
        // Apps Script web apps don't send CORS headers; no-cors still delivers the POST.
        await fetch(SIGNUP_ENDPOINT, { method: 'POST', mode: 'no-cors', body });
        form.classList.add('done');
        say('You’re on the list. We’ll be in touch.');
      } catch {
        btn.disabled = false;
        say('Couldn’t reach the server. Please try again.', true);
      }
    });
  });
})();
