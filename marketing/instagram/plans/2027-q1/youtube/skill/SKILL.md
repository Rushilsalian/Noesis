---
name: yt-shorts
description: >-
  Package, schedule and review YouTube Shorts for Noesis: cut an Instagram reel
  into a YouTube version (no IG handle, no "comment KEYWORD" asks), write the
  title, description, tags and pinned comment, lint them, and schedule them in
  YouTube Studio. Use when the user says "YouTube", "Shorts", "cross-post to
  YouTube", "schedule on YouTube", "YT titles", or asks why Shorts get no views.
---

# yt-shorts

The Instagram plan and the Shorts plan share one video library. YouTube gets its
own cut and its own words, because the two platforms reward different things.

```bash
cd marketing/instagram/plans/2027-q1
PLATFORM=yt QOUT=<dir> python render.py q01 ...          # product reels, YouTube cut
PLATFORM=yt VOUT=<dir> python viral/vrender.py all       # quizzes + explainers, YouTube cut
python youtube/yt.py                                      # shorts.json / shorts.csv / shorts.md
python ../../../../.claude/skills/yt-shorts/ytlint.py youtube/shorts.json
```

## What changes for YouTube (youtube/ytcopy.py does it)

- **No Instagram handle on screen.** The frame shows `usenoesis.dev`.
- **No "Comment LINEAGE"**: there is no keyword-DM automation on YouTube. The
  last card says "Link in description", the voiceover says "Grab the link in
  the description", and the link goes in the description and the pinned comment.
- **"Follow" becomes "Subscribe".**

## Packaging rules (ytlint.py enforces them)

- **Title ≤ 100 characters, and it is the hook.** Shorts titles show on the
  shelf and in search: put the code or the claim in it
  (`Python quiz: what does print(round(2.5)) print?`). No `<` or `>`: YouTube
  rejects them in titles and descriptions (the description uses ＜ ＞).
- **Description**: first line repeats the hook, then the body, one link, the
  subscribe line, then exactly three hashtags, `#shorts` first.
- **Tags**: 5 to 8, ≤ 500 characters in total. Search terms people type, not
  brand words.
- **Pinned comment**: quizzes pin the answer plus the reason; product Shorts
  pin the link. Pin it right after the Short goes live.
- **Never** invented numbers, customers or results. Illustrative numbers say
  so in the description.

## Scheduling

YouTube Studio schedules Shorts for free, so nothing here uses PostZen's monthly cap.

1. Studio → Create → Upload videos. Select up to 15 files at once.
2. For each one, paste the title, description and tags from the pack, set
   "No, it's not made for kids", then set Visibility → Schedule → the date and time (IST).
3. Altered or synthetic content: the voice is synthetic but shows no real
   person or event, so "No" fits YouTube's rule. Switch to "Yes" if a video
   ever imitates a real person or event.
4. After each Short goes live: pin the pinned comment and reply to the first
   comments within the hour.

Slots are one hour after the Instagram reel (10:30, 14:30 and 20:30 IST), so
one person can post the reel, then check the Short.

## Weekly review (Mondays)

From Studio → Analytics → Content → Shorts, log per Short: views, "viewed vs
swiped away" %, average % viewed, subscribers gained. Then:

- **Viewed vs swiped away under 60%**: the first second fails. Change the hook
  or title formula, not the topic.
- **Average % viewed over 100%**: people rewatch. Make more in that format.
- **A topic that wins twice**: give it a weekly slot on both platforms.
- Shorts views take 2 to 4 weeks to move on a new channel. Judge formats over
  four weeks, not single posts.
