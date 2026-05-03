import * as core from '@actions/core';
import * as github from '@actions/github';

async function run() {
  try {
    const token = core.getInput('github_token');
    const apiEndpoint = core.getInput('api_endpoint');

    const octokit = github.getOctokit(token);
    const context = github.context;

    const { owner, repo } = context.repo;
    const commitSha = context.sha;

    const response = await fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        owner,
        repo,
        commitSha
      })
    });

    if (!response.ok) {
      throw new Error(`CodeAutopsy API failed: ${response.statusText}`);
    }

    const { markdownSnippet } = await response.json();

    const { data: readme } = await octokit.rest.repos.getReadme({
      owner,
      repo,
    });

    const readmeContent = Buffer.from(readme.content, 'base64').toString('utf8');

    const startTag = '<!-- CODEAUTOPSY:START -->';
    const endTag = '<!-- CODEAUTOPSY:END -->';
    
    const startIndex = readmeContent.indexOf(startTag);
    const endIndex = readmeContent.indexOf(endTag);

    if (startIndex === -1 || endIndex === -1) {
      core.warning('CodeAutopsy tags not found in README.md.');
      return;
    }

    const before = readmeContent.substring(0, startIndex + startTag.length);
    const after = readmeContent.substring(endIndex);
    const newReadmeContent = `${before}\n\n${markdownSnippet}\n\n${after}`;

    if (readmeContent === newReadmeContent) {
      core.info('No architectural changes detected. README is up to date.');
      return;
    }

    await octokit.rest.repos.createOrUpdateFileContents({
      owner,
      repo,
      path: readme.path,
      message: 'docs(codeautopsy): update architecture graph',
      content: Buffer.from(newReadmeContent).toString('base64'),
      sha: readme.sha,
    });

    core.info('Successfully updated README.md with latest architecture analysis.');

  } catch (error) {
    core.setFailed(error.message);
  }
}

run();