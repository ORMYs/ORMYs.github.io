
    (function() {
      var grid = document.getElementById('customProjectGrid');
      if (!grid) return;
      
      // 默认先强制隐藏卡片墙
      grid.style.setProperty('display', 'none', 'important');
      
      // 开启高频定时器，监控解密状态
      var checkDecrypt = setInterval(function() {
        var hasPasswordPrompt = false;
        
        // 寻找页面上的 Decrypt 按钮或密码输入框
        var buttons = document.getElementsByTagName('button');
        for (var i = 0; i < buttons.length; i++) {
          if (buttons[i].textContent.trim() === 'Decrypt' || buttons[i].textContent.trim() === '解密') {
            hasPasswordPrompt = true;
            break;
          }
        }
        
        // 如果页面上找不到解密按钮了（说明未加密，或者用户输入密码成功解密了）
        if (!hasPasswordPrompt) {
          grid.style.setProperty('display', 'flex', 'important'); // 显示卡片
          clearInterval(checkDecrypt); // 销毁定时器
        }
      }, 100);
    })();
  