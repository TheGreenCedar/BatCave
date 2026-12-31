<script lang="ts">
  export let tone: "healthy" | "warning" | "danger" | "muted" = "healthy";
</script>

<span class={`status-dot status-dot-${tone}`} aria-hidden="true"></span>
