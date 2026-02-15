export class LoadingScreen {
  private container: HTMLDivElement;
  private progressBar: HTMLDivElement;
  private statusText: HTMLDivElement;
  private startPrompt: HTMLDivElement;

  constructor() {
    this.container = document.getElementById('loading-screen') as HTMLDivElement;
    this.progressBar = document.getElementById('loading-progress') as HTMLDivElement;
    this.statusText = document.getElementById('loading-status') as HTMLDivElement;
    this.startPrompt = document.getElementById('start-prompt') as HTMLDivElement;
  }

  updateProgress(progress: number, status: string): void {
    this.progressBar.style.width = `${Math.min(100, progress)}%`;
    this.statusText.textContent = status;
  }

  showStartPrompt(onStart: () => void): void {
    this.startPrompt.style.display = 'block';
    this.statusText.textContent = '';

    const handleClick = () => {
      this.container.removeEventListener('click', handleClick);
      this.container.removeEventListener('touchstart', handleClick);
      onStart();
    };

    this.container.addEventListener('click', handleClick);
    this.container.addEventListener('touchstart', handleClick);
  }

  hide(): void {
    this.container.style.transition = 'opacity 0.5s ease';
    this.container.style.opacity = '0';
    setTimeout(() => {
      this.container.style.display = 'none';
    }, 500);
  }
}
