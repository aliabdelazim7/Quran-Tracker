# Production Branch Protection & Release Governance Guide
# 'رحلتي مع القرآن' (Quran Tracker)

---

## 1. Executive Summary & Audit Context

During the SRE & DevOps audit, **Finding DEVOPS-P0-01** identified that the primary production branch (`main`) in `https://github.com/aliabdelazim7/Quran-Tracker.git` had **zero branch protection rules** and an empty rulesets configuration (`[]`). 

### Audit Evidence:
- `gh api repos/aliabdelazim7/Quran-Tracker/branches/main/protection` returned `HTTP 404 (Branch not protected)`.
- 100% of repository commits were pushed directly to `main`.
- 7 consecutive failing GitHub Actions CI runs (`45439438541` through `45498898235`) landed directly on `main` and immediately triggered Vercel production deployments.

This guide provides automated GitHub CLI (`gh`) scripts and step-by-step console instructions to enforce strict branch protection on `main`.

---

## 2. Option A: Automated Configuration via GitHub CLI (`gh`)

Ensure the GitHub CLI is authenticated with repository administration privileges (`gh auth login`).

### Step 1: Create Modern GitHub Repository Ruleset (Recommended)

GitHub Rulesets provide modern, granular branch protection. Run the following command from your terminal:

```bash
gh api --method POST \
  -H "Accept: application/vnd.github+json" \
  /repos/aliabdelazim7/Quran-Tracker/rulesets \
  --input - << 'EOF'
{
  "name": "Production Main Protection",
  "target": "branch",
  "enforcement": "active",
  "conditions": {
    "ref_name": {
      "include": [
        "refs/heads/main"
      ],
      "exclude": []
    }
  },
  "rules": [
    {
      "type": "deletion"
    },
    {
      "type": "non_fast_forward"
    },
    {
      "type": "pull_request",
      "parameters": {
        "required_approving_review_count": 1,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true
      }
    },
    {
      "type": "required_status_checks",
      "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [
          {
            "context": "build-and-test"
          }
        ]
      }
    }
  ],
  "bypass_actors": [
    {
      "actor_id": 1,
      "actor_type": "RepositoryRole",
      "bypass_mode": "pull_request"
    }
  ]
}
EOF
```

---

### Step 2: Alternative — Classic Branch Protection API

If you prefer classic GitHub branch protection instead of Rulesets, run:

```bash
gh api --method PUT \
  -H "Accept: application/vnd.github+json" \
  /repos/aliabdelazim7/Quran-Tracker/branches/main/protection \
  --input - << 'EOF'
{
  "required_status_checks": {
    "strict": true,
    "contexts": [
      "build-and-test"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 1,
    "require_last_push_approval": false
  },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false,
  "block_creations": false,
  "required_conversation_resolution": true,
  "lock_branch": false,
  "allow_fork_syncing": true
}
EOF
```

---

## 3. Option B: GitHub Web Console Setup (Step-by-Step)

If configuring via the GitHub web interface:

1. Navigate to: `https://github.com/aliabdelazim7/Quran-Tracker/settings/branches`.
2. Under **Branch protection rules**, click **Add branch protection rule** (or **Rulesets** -> **New ruleset**).
3. Set **Branch name pattern** to: `main`.
4. Configure the following protection checkboxes:
   - [x] **Require a pull request before merging**
     - Require approvals: **1**
     - [x] Dismiss stale pull request approvals when new commits are pushed
     - [x] Require conversation resolution before merging
   - [x] **Require status checks to pass before merging**
     - [x] Require branches to be up to date before merging
     - Search and select: **`build-and-test`** (from `.github/workflows/ci.yml`)
   - [x] **Block force pushes** (prevent `git push --force`)
   - [x] **Block branch deletions** (prevent accidental deletion of `main`)
5. Click **Save changes** (or **Create ruleset**).

---

## 4. Verification & Testing Procedure

Verify that branch protection is operational:

### 1. Verification via GitHub CLI:
```bash
gh api repos/aliabdelazim7/Quran-Tracker/rulesets
```
*Expected response: An array containing the `Production Main Protection` ruleset with status `"enforcement": "active"`.*

### 2. Verification via Git Push Test:
Attempt to push a commit directly to `main`:
```bash
git checkout main
git commit --allow-empty -m "test: direct push protection"
git push origin main
```
*Expected terminal output:*
```
remote: Resolving deltas: 100% (1/1), completed with 1 local object.
remote: error: GH006: Protected branch update failed for refs/heads/main.
remote: error: Changes must be made through a pull request.
To https://github.com/aliabdelazim7/Quran-Tracker.git
 ! [remote rejected] main -> main (protected branch hook declined)
error: failed to push some refs to 'https://github.com/aliabdelazim7/Quran-Tracker.git'
```

---

## 5. Daily Development & PR Workflow

Once protection is active, all contributors follow the standard GitHub Flow:

```bash
# 1. Create a local feature branch
git checkout -b feature/your-feature-name

# 2. Make your changes and commit
git add .
git commit -m "feat(module): description of changes"

# 3. Push feature branch to GitHub
git push -u origin feature/your-feature-name

# 4. Open a Pull Request using GitHub CLI
gh pr create --title "feat: your feature title" --body "Summary of changes"

# 5. CI will automatically run unit tests, linter, migration verification, and build.
# Once approved and passing CI, squash and merge into main!
```

---

## 6. Emergency Break-Glass Protocol

In the event of a catastrophic production outage requiring an immediate hotfix:
1. Designated repository administrators (`aliabdelazim7`) have bypass authority configured in the ruleset.
2. The emergency fix must be tagged: `git commit -m "hotfix(p0): emergency bypass [authorized by SRE]"`
3. A retroactive pull request must be opened immediately following the deployment to document the incident and post-mortem.
