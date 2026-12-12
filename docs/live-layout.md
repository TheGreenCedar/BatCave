# Live layout and inspection

## Start with the machine

In **Overview**, pick CPU, memory, disk or network to see up to five leading workloads. The machine’s processor, cores, memory, uptime and process count sit alongside the list. Open **System details** to see all four graphs and individual core loads. Choose a graph heading to enlarge it in place.

![Overview on macOS with Memory selected. The list ranks workloads by memory use.](images/batcave-021-overview-macos.jpg)

## Start with a time

In **History**, hover over a graph to compare all four resources at that moment. Click to hold the time and see which processes were running, including any that have since exited. Use the arrow keys to step through readings. **Go live** returns to the moving charts.

Here, a click on **Disk** at **13:50:51** ranks the recorded processes by I/O. Three Python processes have the same name. Look at the process ID (PID) to tell them apart.

![History at 13:50:51. The Mac is using 63% CPU. The second Python row shows PID 62787 at 99% of one core.](images/batcave-021-selected-macos.jpg)

Open the second row. PID **62787** had already exited when we opened it. Its four graphs still show that second. **99%** means it used almost one full core. The **63%** above measures the whole machine.

![The exited Python process at 13:50:51 used 99% of one core, 86 MB of memory, 92 KB/s of I/O and no network traffic.](images/batcave-021-process-macos.jpg)

Select a heading to [enlarge one graph](images/batcave-021-expanded-macos.jpg). All four keep the same time. **Show latest** returns to the most recent reading. **System details** takes the selected time back to the machine graphs.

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
