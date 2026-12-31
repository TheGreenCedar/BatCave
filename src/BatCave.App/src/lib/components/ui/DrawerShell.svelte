<script lang="ts">
  import X from "phosphor-svelte/lib/X";
  import { focusDialogStart, trapDialogFocus } from "../../dialogFocus";

  export let open = true;
  export let manageOpener = true;
  export let id: string | undefined = undefined;
  export let dialogClass = "";
  export let scrollClass = "";
  export let headerClass = "";
  export let headerAriaLabel: string | undefined = undefined;
  export let ariaLabel: string | undefined = undefined;
  export let ariaLabelledBy: string | undefined = undefined;
  export let size: "sm" | "md" = "md";
  export let closeLabel: string;
  export let closeClass = "";
  export let onClose: () => void = () => {};

  let dialog: HTMLDialogElement | null = null;
  let opener: HTMLElement | null = null;
  let shouldRestoreOpener = false;

  export function scrollTop(): void {
    dialog?.querySelector(".ui-drawer-scroll")?.scrollTo(0, 0);
  }

  export function focusStart(): void {
    if (dialog) focusDialogStart(dialog);
  }

  $: if (dialog) syncDialog(dialog, open);

  function syncDialog(element: HTMLDialogElement, shouldOpen: boolean): void {
    if (shouldOpen && !element.open) {
      if (manageOpener) {
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        shouldRestoreOpener = true;
      }
      element.showModal();
      focusDialogStart(element);
    } else if (!shouldOpen && element.open) {
      element.close();
      restoreOpener();
    }
  }

  function restoreOpener(): void {
    if (!manageOpener || !shouldRestoreOpener) return;
    shouldRestoreOpener = false;
    const target = opener;
    opener = null;
    if (target && target.isConnected && !target.closest("dialog:not([open])")) {
      target.focus();
      return;
    }
    const fallback = document.querySelector<HTMLElement>(".settings-action, main[tabindex='-1']");
    fallback?.focus();
  }

  function requestClose(): void {
    dialog?.close();
    restoreOpener();
    onClose();
  }

  function handleBackdropClick(event: MouseEvent): void {
    if (event.target !== dialog || !dialog) return;
    const rect = dialog.getBoundingClientRect();
    const outside =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (outside) requestClose();
  }

  function handleCancel(event: Event): void {
    event.preventDefault();
    requestClose();
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      requestClose();
      return;
    }
    if (dialog) {
      trapDialogFocus(event, dialog);
    }
  }
</script>

<dialog
  bind:this={dialog}
  {id}
  class={`ui-drawer ui-drawer-${size} ${dialogClass}`.trim()}
  aria-label={ariaLabel}
  aria-labelledby={ariaLabelledBy}
  tabindex="-1"
  oncancel={handleCancel}
  onclose={restoreOpener}
  onkeydown={handleKeydown}
  onclick={handleBackdropClick}
>
  <header class={`ui-drawer-header ${headerClass}`.trim()} aria-label={headerAriaLabel}>
    <div class="ui-drawer-title">
      <slot name="heading" />
    </div>
    <div class="ui-drawer-actions">
      <slot name="actions" />
      <button
        class={`ui-btn-icon ui-drawer-close ${closeClass}`.trim()}
        type="button"
        aria-label={closeLabel}
        title={closeLabel}
        data-dialog-initial-focus
        onclick={requestClose}
      >
        <X size={16} weight="bold" aria-hidden="true" />
      </button>
    </div>
  </header>

  <div class={`ui-drawer-scroll ${scrollClass}`.trim()}>
    <slot />
  </div>
</dialog>
