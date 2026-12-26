## Step 2: Find a Mac — by machine, not by project

**First, is this the Mac?** Run `xcodebuild -version`. When it answers with a version, build and test here:
follow the brief's own commands in this session, and hand nothing off.

Otherwise use the first of these that answers, in this order: the sessions the owner file names for iOS
work, then the Mac session name setting (it may hold several names, separated by commas). When the
first is busy or offline, try the next. With neither, match by name as below.

A Mac session gets iOS work only. Backend, web and Android checks stay on this machine.

`ListAgents`, then pick a session **whose name identifies the machine**, e.g. one containing
`macbook`, `mac`, `mbp`.

**Do not pick a session because its name matches the project.** A session called
`Ritchies Specialist` is named after the work, not the hardware, and may be running on Linux, in the
cloud, or anywhere else. This has already cost a real session four unanswered messages and a wrong
report to the user. If no name clearly identifies a Mac, **ask the user which session has Xcode**
rather than guessing.

If the target has no history with this work, write the brief from scratch — repo, what changed, why.
Assume zero context.
