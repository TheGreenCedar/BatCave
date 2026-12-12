# Live layout and inspection

## Start with the machine

**Overview** shows the operating system, processor, cores, memory, uptime and process count beside the five leading workloads. Pick a resource to rank the list. Open **System details** to compare CPU, memory, disk and network. Choose a graph heading to enlarge it and see details such as individual core loads or disk totals below the graphs.

## Start with a time

In **History**, hover over a graph to compare all four resources at that moment. Click to hold the time and see which processes were running, including any that have since exited. Use the arrow keys to step through readings. **Go live** returns to the moving charts.

Open a process to see that moment across all four graphs. In process, group and system details, hover to compare readings, click to hold a time and use the arrow keys to step through it. **Show latest** resumes live readings. From a process, **System details** carries the selected time across to the machine.

In **Settings**, **Reset chart history** clears the machine graphs and the selected time. You can still open a process in **Explore** to see its own history.

The charts can show up to 360 samples from this session, about six minutes at one second per sample. The process archive shares a 64 MiB budget. Older readings can be released sooner. A gap or dash means no usable reading. A measured zero is still zero. An identifier can be reused after a process exits, so BatCave also checks when it started.

## Start with a process

In **Explore**, search by name, executable path or process ID. Turn off **Group processes** to compare individuals. Results are paged in sets of 48, keeping groups together. Open a group, select a member and use **Back to group** to return. Press Escape or click outside the inspector to close it.

The lists hold their order while the pointer or keyboard focus is inside. Measurements continue to update. **Previous** marks an old listing whose identity or membership changed. Choose **Update order** or leave the list to refresh its order.

CPU, process I/O and network in the live lists average available readings from the last five samples. A new process shows its readings immediately and joins the ranking after three samples with a verified start time. Memory shows the current reading. The inspector shows individual samples, so a short spike can look higher there. Process I/O can include cached data, and memory can be shared across processes.

Zoom with Command on macOS or Ctrl on Windows and Linux, plus **+** or **−**. Use the same modifier with **0** to reset. Windows uses WebView2 zoom. macOS and Linux use Tauri’s zoom command.

## Check the layout

From `src/BatCave.App`, run `npm run verify` and `npm run test:accessibility`. Set `BATCAVE_ACCESSIBILITY_TEST_PORT` if the default port is busy.

The browser suite checks drawer dismissal and focus, resizing, full-width list geometry, long status text, 200% text, quality reasons, history, and existing rate formatting. Browser fixture checks and screenshots prove layout only. Fresh native Windows acceptance must bind screenshots and interactions to the actual source and installed app identity before reporting the product behavior as verified. See [design QA](../design-qa.md).
