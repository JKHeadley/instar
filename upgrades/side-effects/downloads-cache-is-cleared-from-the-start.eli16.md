# A new agent clears the download cache from the start; build files and old transcripts have their own switch

Programs that are installed on a computer are downloaded first. The tool that does this, npm, keeps every download in case it is needed again. It never throws anything away by itself. After some months this folder can hold many gigabytes.

Agents have had a cleaner for this for a while. It empties the folder when it is over 5 GiB, and never while something is being installed. What is needed later is simply downloaded again.

But this cleaner was switched off, except on the agents that build this software. Everybody else got a report when the disk was nearly full, with the offer to clean. Until somebody answered, the folder went on growing.

There was a reason for the caution. One switch stood for four things. Two of them are harmless: the downloads, and what an interrupted update left behind. The third, the build files of Xcode, can be made again, but the next build then takes long. The fourth, very old conversation transcripts, does not come back.

Now the switch stands for the two harmless things only, and it is on from the start. Build files and transcripts each have a switch of their own, and these are off until somebody wants them.

For agents that exist already, nothing changes. If the cleaner was running, it goes on clearing all four, because the update writes both new switches as on. If it was off, it stays off. The settings do not show whether a person chose that or whether it was only the old default, and a choice must not be overridden.

To undo the change, revert it.
