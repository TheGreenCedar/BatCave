<script lang="ts">
  import MagnifyingGlass from "phosphor-svelte/lib/MagnifyingGlass";

  export let id: string | undefined = undefined;
  export let value = "";
  export let placeholder = "";
  export let ariaLabel: string;
  export let title: string | undefined = undefined;
  export let shortcut: string | undefined = undefined;
  export let disabled = false;
  export let extraClass = "";
  export let onInput: ((value: string) => void) | undefined = undefined;

  function handleInput(event: Event & { currentTarget: HTMLInputElement }): void {
    value = event.currentTarget.value;
    onInput?.(value);
  }
</script>

<label class={`ui-search ${extraClass}`.trim()} for={id}>
  <MagnifyingGlass size={16} weight="regular" aria-hidden="true" />
  <input
    {id}
    type="text"
    {value}
    oninput={handleInput}
    aria-label={ariaLabel}
    {title}
    {placeholder}
    autocomplete="off"
    {disabled}
  />
  {#if shortcut}
    <kbd aria-hidden="true">{shortcut}</kbd>
  {/if}
</label>
