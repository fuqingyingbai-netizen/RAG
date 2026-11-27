window.KnowledgeNoteInteractions = {
  props: { noteId: {type: String, required: true}, fetchApi: {type: Function, required: true} },
  emits: ['counts'],
  data() {
    return { loaded: false, busy: false, error: '', helpful: false, helpful_count: 0, comment_count: 0,
      comments: [], draft: '', replyDraft: '', replying: null, disposed: false };
  },
  computed: {
    threads() {
      const replies = new Map();
      for (const comment of this.comments) {
        if (!comment.parent_id) continue;
        if (!replies.has(comment.parent_id)) replies.set(comment.parent_id, []);
        replies.get(comment.parent_id).push(comment);
      }
      return this.comments.filter(comment => !comment.parent_id)
        .map(comment => ({...comment, replies: replies.get(comment.id) || []}));
    }
  },
  mounted() { this.load(); },
  beforeUnmount() { this.disposed = true; },
  methods: {
    async request(suffix, method, body) {
      const options = body ? {method, headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {};
      const response = await this.fetchApi('/company-knowledge/notes/' + encodeURIComponent(this.noteId) + suffix, options);
      const data = await response.json();
      if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '操作未完成，请重试。');
      return data;
    },
    counts(data) {
      this.helpful_count = data.helpful_count;
      this.comment_count = data.comment_count;
      this.$emit('counts', {helpful_count: data.helpful_count, comment_count: data.comment_count});
    },
    async perform(action) {
      if (this.busy) return;
      this.busy = true;
      this.error = '';
      try { await action(); } catch (error) { if (!this.disposed) this.error = error.message; }
      finally { if (!this.disposed) this.busy = false; }
    },
    load() {
      return this.perform(async () => {
        const data = await this.request('/interactions');
        if (this.disposed) return;
        this.comments = data.comments;
        this.helpful = data.helpful;
        this.loaded = true;
        this.counts(data);
      });
    },
    toggleHelpful() {
      return this.perform(async () => {
        const data = await this.request('/helpful', 'PUT', {helpful: !this.helpful});
        if (this.disposed) return;
        this.helpful = data.helpful;
        this.counts(data);
      });
    },
    startReply(id) {
      this.replying = id;
      this.replyDraft = '';
      this.$nextTick(() => this.$el.querySelector('[data-reply-input]')?.focus());
    },
    post(parent_id = null) {
      const field = parent_id ? 'replyDraft' : 'draft';
      const body = this[field].trim();
      if (!body) return;
      return this.perform(async () => {
        const data = await this.request('/comments', 'POST', {body, parent_id});
        if (this.disposed) return;
        this.comments.push(data.comment);
        this[field] = '';
        if (parent_id) this.replying = null;
        this.counts(data);
      });
    },
    time(value) { return new Date(value).toLocaleString('zh-CN', {month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'}); },
  },
  template: `<section class="kni" aria-label="笔记互动" :aria-busy="busy">
    <p v-if="error" class="kni-error" role="alert">{{error}} <button v-if="!loaded" type="button" @click="load">重试</button></p>
    <p v-if="!loaded && busy" role="status">正在加载评论…</p>
    <template v-if="loaded">
      <div class="kni-actions">
        <button type="button" class="kni-helpful" :aria-pressed="helpful" :disabled="busy" @click="toggleHelpful">
          <i class="fa-regular fa-thumbs-up" aria-hidden="true"></i> 有帮助 {{helpful_count}}
        </button>
        <span role="status">评论 {{comment_count}}</span>
      </div>
      <h3>评论</h3>
      <form class="kni-form" @submit.prevent="post()">
        <textarea v-model="draft" aria-label="评论内容" placeholder="补充经验或提出问题…" maxlength="2000" rows="2" :disabled="busy"></textarea>
        <button class="kni-primary" :disabled="busy || !draft.trim()">发表评论</button>
      </form>
      <p v-if="!threads.length" class="kni-empty">还没有评论，欢迎补充你的经验。</p>
      <article v-for="comment in threads" :key="comment.id" class="kni-thread">
        <header><strong>{{comment.author}}</strong><span v-if="comment.by_author" class="kni-author">作者</span><time :datetime="comment.created_at">{{time(comment.created_at)}}</time></header>
        <p>{{comment.body}}</p>
        <button type="button" class="kni-reply-button" :disabled="busy" @click="startReply(comment.id)">回复</button>
        <div v-if="comment.replies.length" class="kni-replies">
          <article v-for="reply in comment.replies" :key="reply.id">
            <header><strong>{{reply.author}}</strong><span v-if="reply.by_author" class="kni-author">作者</span><time :datetime="reply.created_at">{{time(reply.created_at)}}</time></header>
            <p>{{reply.body}}</p>
          </article>
        </div>
        <form v-if="replying === comment.id" class="kni-form kni-replies" @submit.prevent="post(comment.id)">
          <textarea v-model="replyDraft" data-reply-input :aria-label="'回复 '+comment.author" :placeholder="'回复 '+comment.author+'…'" maxlength="2000" rows="2" :disabled="busy"></textarea>
          <button type="button" :disabled="busy" @click="replying=null">取消</button>
          <button class="kni-primary" :disabled="busy || !replyDraft.trim()">发表回复</button>
        </form>
      </article>
    </template>
  </section>`,
};
