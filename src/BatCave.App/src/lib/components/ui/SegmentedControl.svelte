<script lang="ts">
  interface SegmentedOption {
    value: string;
    label: string;
    ariaLabel?: string;
    title?: string;
  }

  export let options: SegmentedOption[];
  export let value: string;
  export let ariaLabel: string;
  export let fullWidth = false;
  export let disabled = false;
  export let extraClass = "";
  export let onChange: (value: string) => void;
</script>

<div
  class={`segmented ui-segmented ${fullWidth ? "ui-segmented-full" : ""} ${extraClass}`.trim()}
  role="group"
  aria-label={ariaLabel}
>
  {#each options as option (option.value)}
    <button
      class:active={value === option.value}
      type="button"
      aria-label={option.ariaLabel}
      aria-pressed={value === option.value}
      title={option.title}
      {disabled}
      onclick={() => onChange(option.value)}
    >
      <span>{option.label}</span>
    </button>
  {/each}
</div>
