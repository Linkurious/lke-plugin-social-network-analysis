let nestedWaitings = 0;

export function startWaiting() {
  nestedWaitings++;
  document.getElementById('spinner')?.classList.add('show');
}

export function stopWaiting() {
  nestedWaitings--;
  if (nestedWaitings === 0) {
    document.getElementById('spinner')?.classList.remove('show');
  }
}

export async function runLongTask(cb: () => unknown | Promise<unknown>) {
  startWaiting();
  return Promise.resolve(cb()).finally(() => stopWaiting());
}

interface PopupPromiseResolvers {
  resolve: (closedByUser: boolean) => void;
  reject: (reason?: never) => void;
}
let popupResolvers: PopupPromiseResolvers | undefined = undefined;
export async function showPopup(style: 'info' | 'error', message: string, blockApp = false) {
  return new Promise((resolve, reject) => {
    if (popupResolvers) {
      popupResolvers.resolve(false);
    }
    popupResolvers = {resolve: resolve, reject: reject};
    const popup = document.getElementById('popup') as HTMLDivElement;
    const close = popup.querySelector('.close') as HTMLAnchorElement;
    const titleElement = popup.querySelector('.popupTitle') as HTMLHeadingElement;
    const messageElement = popup.querySelector('.popupMessage') as HTMLParagraphElement;

    titleElement.textContent = style === 'info' ? 'Information' : 'Error';
    messageElement.replaceChildren();
    for (const line of message.split('\n')) {
      const p = document.createElement('p');
      p.textContent = line;
      messageElement.appendChild(p);
    }

    if (blockApp) {
      close.classList.add('none');
      popup.classList.add('hider');
    } else {
      close.classList.remove('none');
      popup.classList.remove('hider');
    }

    popup.classList.add('show');
  });
}

export function closePopup(this: HTMLDivElement) {
  this.closest('.popupContainer')?.classList.remove('show');
  if (popupResolvers) {
    popupResolvers.resolve(true);
    popupResolvers = undefined;
  }
}

window.addEventListener('load', () => {
  document
    .querySelectorAll('.popup .close')
    .forEach((p) => (<HTMLAnchorElement>p).addEventListener('click', closePopup));
});
