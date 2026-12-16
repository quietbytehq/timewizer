# Releasing Timewizer

The full checklist (versions, Flathub) is in [PACKAGING.md](PACKAGING.md), under "Every release".
This page covers what happens after the tag is pushed, and how the snap reaches everyone.

## What the tag builds

Pushing a tag `vX.Y.Z` to the public repository runs the **Release** workflow:

| Job | Makes | Where it goes |
|---|---|---|
| linux | `.deb` and `.AppImage` (built on Ubuntu 22.04), with `SHA256SUMS-linux.txt` | a **draft** GitHub release |
| windows | setup `.exe` and `.msi`, with `SHA256SUMS-windows.txt` | the same draft release |
| snap | `timewizer_X.Y.Z_amd64.snap` | the Snap Store **candidate** channel (and the run's files) |

Nothing reaches users by itself: the GitHub release stays a draft and the snap stays in candidate
until you publish them.

## 1. Check the draft GitHub release

Open the **Releases** page of the public repository, open the draft, download the installers and try
them (Ubuntu: the `.deb`; Windows: the setup `.exe`). Then press **Publish release**.

## 2. Test the snap from the candidate channel

On an Ubuntu computer:

```
sudo snap install timewizer --candidate        # first time
sudo snap refresh timewizer --candidate        # if Timewizer is already installed as a snap
snap info timewizer                            # the candidate line shows the version and revision
```

Open Timewizer, open a school file, build a timetable and save a PDF. To go back to the normal version
afterwards: `sudo snap refresh timewizer --stable`.

## 3. Promote the snap to stable

Once the candidate works, move that same build to stable. Either:

**With the command line** (on a computer where you ran `snapcraft login`):

```
snapcraft promote timewizer --from-channel latest/candidate --to-channel latest/stable --yes
```

**Or on the website:**

1. Open <https://snapcraft.io/timewizer/releases> and sign in.
2. In the **latest/candidate** row, find the new revision (the version number is shown next to it).
3. Open the menu on that revision, choose **Promote to: latest/stable**, then press **Save**.

`snap info timewizer` then shows the same revision for stable and candidate. Installed snaps update
on their own within a few hours.

If the candidate does not work, do not promote it: fix the problem and release the next version
(for example 0.2.3). A version number can be uploaded only once.
