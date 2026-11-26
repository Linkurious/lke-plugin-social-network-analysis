@Library('linkurious-shared')_

nodeJob {
  // General
  projectName = "linkurious/lke-plugin-social-network-analysis"
  podTemplateNames = ['jnlp-agent-node']

  runUnitTests = false
  runE2eTests = false
  runDependencyVersionCheck = false

  createGitTag = true
  gitTagPrefix = 'v'
  runBookeeping = true

  //static asset upload
  runPrivateNpmPublish = false
  binaries = ["lke-plugin-social-network-analysis.lke"]
  groupId = 'com.linkurious.plugins'

  githubRelease = true

}
