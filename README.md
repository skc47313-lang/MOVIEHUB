# MovieHub – Setup Guide (Hinglish)

Site: https://skc47313-lang.github.io/MOVIEHUB/  |  Admin: site URL ke aage `#admin`

## 1. Update kaise karein
1. GitHub repo `skc47313-lang/MOVIEHUB` > purani files delete karke is zip ki saari files upload karo (`google100c95d1bb879abe.html` bhi rehne do).
2. Firebase Console > Firestore > Rules me `firestore.rules` paste karo, `PASTE_ADMIN_UID` ki jagah apna UID (Authentication > Users) daalo > Publish.
3. 1-2 minute baad site hard-refresh (Ctrl+Shift+R).

## 2. Movie / Web Series add karna
- Admin > **Add Movie / Series** > Type chuno.
- **Movie**: Watch link + download rows. Koi bhi URL chalega (Drive, pCloud, Dropbox, direct mp4/m3u8, YouTube, Vimeo...).
- **Web Series**: season banao > link columns (jaise `720p Drive`, `720p Instant`, `1080p Drive`) > episodes me title, watch link aur har column ka download link. "Add N episodes" aur "Bulk paste" se fast kaam hota hai. Complete season pack (zip) bhi add kar sakte ho.
- Download button link ko naye tab me kholta hai.

## 3. Homepage Strip (poster row)
Admin > Homepage Strip: titles chuno, ▲▼ se order badlo. "Reset to automatic" se latest titles dikhte hain.

## 4. Theme
Admin > Settings > Appearance: visitors ke liye default Light/Dark aur brand colour. Visitor ka apna sun/moon toggle sirf uske browser me save hota hai.

## 5. Image upload (free)
1. GitHub par **doosra public repo** banao, e.g. `moviehub-img` (README ke saath).
2. Settings > Developer settings > Fine-grained token: sirf us repo ka access, permission *Contents: Read and write*.
3. Admin > Settings > Image uploads me repo (`skc47313-lang/moviehub-img`) aur token daalo > Test GitHub connection > Save.
Images jsDelivr CDN se free serve hoti hain. Alternative: ImgBB key. Ya bas koi bhi image URL paste karo.

## 6. Free limits
Har page view me ~2-3 Firestore reads; data 3 minute browser me cache hota hai. Spark plan: 50,000 reads/day free. Bill nahi aayega (Blaze par mat jao).

## 7. Search Console
Verification file `google100c95d1bb879abe.html` repo me rehne do. Sitemap: Admin > Tools & SEO se naya generate karke `sitemap.xml` replace karo.

## Security
Admin sirf `#admin` se, Firebase email/password login; writes sirf tumhare UID ke liye. 5 galat attempts par 5 min lock, 30 min idle par auto logout.
