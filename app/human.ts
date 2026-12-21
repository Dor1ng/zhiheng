let loading: Promise<any> | undefined;
function load() {
  return (loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.onload = () => resolve((window as any).turnstile);
    script.onerror = () => {
      loading = undefined;
      reject(Error("人机验证加载失败，请重试"));
    };
    document.head.append(script);
  }));
}
export async function checkHuman(sitekey: string, action: string) {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", "人机验证");
  const container = document.createElement("div"),
    cancel = document.createElement("button");
  container.textContent = "正在加载人机验证…";
  cancel.textContent = "取消";
  dialog.append(container, cancel);
  document.body.append(dialog);
  dialog.showModal();
  let widget: string | undefined, api: any, timer: number | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const abort = () => reject(Error("人机验证未完成，请重试"));
      timer = window.setTimeout(abort, 90000);
      dialog.oncancel = abort;
      cancel.onclick = abort;
      load()
        .then((provider) => {
          if (!dialog.isConnected) return;
          api = provider;
          container.replaceChildren();
          widget = api.render(container, {
            sitekey,
            action,
            callback: resolve,
            "error-callback": abort,
            "expired-callback": abort,
          });
        })
        .catch(reject);
    });
  } finally {
    clearTimeout(timer);
    dialog.remove();
    if (widget) api.remove(widget);
  }
}
