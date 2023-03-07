export function delay(ms: number) {
  return new Promise((res) => setTimeout(res, ms));
}

let nestedWaitings = 0;

function startWaiting(hideApp: boolean) {
  nestedWaitings++;
  const spinner = document.getElementById('spinner') as HTMLDivElement;
  if (hideApp) {
    spinner.classList.add('hider');
  }
  spinner.classList.add('show');
}

function stopWaiting() {
  nestedWaitings--;
  if (nestedWaitings === 0) {
    const spinner = document.getElementById('spinner') as HTMLDivElement;
    spinner.classList.remove('hider');
    spinner.classList.remove('show');
  }
}

export async function runLongTask(cb: () => unknown | Promise<unknown>, hideApp = false) {
  startWaiting(hideApp);
  return Promise.resolve(typeof cb === 'function' ? cb() : cb).finally(() => stopWaiting());
}

interface PopinPromiseResolvers {
  resolve: (closedByUser: boolean) => void;
  reject: (reason?: never) => void;
}
let popinResolvers: PopinPromiseResolvers | undefined = undefined;
export async function showPopin(style: 'info' | 'error', message: string, hideApp = false) {
  return new Promise((resolve, reject) => {
    if (popinResolvers) {
      popinResolvers.resolve(false);
    }
    popinResolvers = {resolve: resolve, reject: reject};
    const popin = document.getElementById('popin') as HTMLDivElement;
    const close = popin.querySelector('.close') as HTMLAnchorElement;
    const titleElement = popin.querySelector('.popinTitle') as HTMLHeadingElement;
    const messageElement = popin.querySelector('.popinMessage') as HTMLParagraphElement;

    titleElement.textContent = style === 'info' ? 'Information' : 'Error';
    messageElement.replaceChildren();
    for (const line of message.split('\n')) {
      const p = document.createElement('p');
      p.textContent = line;
      messageElement.appendChild(p);
    }

    if (hideApp) {
      close.classList.add('none');
      popin.classList.add('hider');
    } else {
      close.classList.remove('none');
      popin.classList.remove('hider');
    }

    popin.classList.add('show');
  });
}

function closePopin(this: HTMLDivElement) {
  this.closest('.popin')?.classList.remove('show');
  if (popinResolvers) {
    popinResolvers.resolve(true);
    popinResolvers = undefined;
  }
}

window.addEventListener('load', () => {
  document
    .querySelectorAll('.popin .close')
    .forEach((p) => (<HTMLAnchorElement>p).addEventListener('click', closePopin));
});
