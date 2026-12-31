function enableCopy(button) {
  const address = document.getElementById(button.getAttribute('commandfor'));
  const status = button.closest('.comparison').querySelector('[role="status"]');
  const label = button.querySelector('span');
  const icon = button.querySelector('use');
  let timer;

  function reset() {
    clearTimeout(timer);
    button.removeAttribute('data-copied');
    icon.setAttribute('href', '#copy');
    label.textContent = 'Copy link';
    status.textContent = '';
  }

  async function copyLink() {
    reset();
    try {
      await navigator.clipboard.writeText(address.textContent);
      button.setAttribute('data-copied', '');
      icon.setAttribute('href', '#check');
      label.textContent = 'Copied';
      status.textContent = 'Link copied';
      timer = setTimeout(reset, 2200);
    } catch {
      window.getSelection().selectAllChildren(address);
      status.textContent = 'Copy blocked. Copy the selected link manually.';
      timer = setTimeout(reset, 6500);
    }
  }

  if ('CommandEvent' in window) {
    address.addEventListener('command', event => {
      if (event.command === '--copy') copyLink();
    });
  } else {
    button.addEventListener('click', copyLink);
  }
  button.hidden = false;
}

document.querySelectorAll('button[command="--copy"]').forEach(enableCopy);
